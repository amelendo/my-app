package com.amelendo.trailnavigator;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;

/**
 * Détection de chute optionnelle (Android), active seulement pendant une
 * course. Seuils prudents pour limiter les faux positifs :
 *  1. chute libre : magnitude < 3 m/s² pendant au moins 150 ms ;
 *  2. impact : magnitude > 25 m/s² dans les 1,8 s qui suivent ;
 *  3. immobilité : magnitude à 9,81 ± 2 m/s² pendant environ 8 s d'affilée.
 * Alors un compte à rebours de 30 s démarre (vibration, notification, bouton
 * « Je vais bien »). S'il expire sans annulation, le SMS d'alerte part.
 * Aucun appel n'est jamais passé automatiquement.
 */
public class FallDetectionService extends Service implements SensorEventListener {

    static final String ACTION_START = "com.amelendo.trailnavigator.FALL_START";
    static final String ACTION_STOP = "com.amelendo.trailnavigator.FALL_STOP";
    private static final String CHANNEL_SERVICE = "trail_fall_service";
    private static final String CHANNEL_ALERT = "trail_fall_alert";
    private static final int NOTIF_SERVICE = 4101;
    private static final int NOTIF_COUNTDOWN = 4102;
    private static final int NOTIF_ALERT = 4103;

    static final int COUNTDOWN_S = 30;
    private static final long FREEFALL_MIN_MS = 150L;
    private static final double FREEFALL_MAX_G = 3.0;
    private static final long IMPACT_WINDOW_MS = 1800L;
    private static final double IMPACT_MIN_G = 25.0;
    private static final long STILL_MIN_MS = 8000L;
    private static final double STILL_TOLERANCE = 2.0;
    private static final double GRAVITY = 9.81;
    private static final int STILL_MIN_SAMPLES = 16;
    private static final long RETRY_INTERVAL_MS = 60_000L;

    private enum State {
        IDLE,
        FREEFALL,
        IMPACT_WAIT,
        STILL,
        COUNTDOWN,
    }

    private static volatile boolean running = false;
    private static FallDetectionService instance = null;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private SensorManager sensorManager;
    private PowerManager.WakeLock wakeLock;
    private State state = State.IDLE;
    private long freefallStartMs = 0L;
    private long stillStartMs = 0L;
    private int stillSamples = 0;
    private boolean countdownCancelled = false;

    private final Runnable countdownExpire = () -> {
        if (state == State.COUNTDOWN && !countdownCancelled) fireAlert();
    };

    private final Runnable countdownReminder = new Runnable() {
        @Override
        public void run() {
            if (state != State.COUNTDOWN) return;
            vibrateOneShot(350);
            handler.postDelayed(this, 10_000L);
        }
    };

    private final Runnable retryTick = new Runnable() {
        @Override
        public void run() {
            FallAlertSms.retryIfQueued(FallDetectionService.this);
            refreshAlertNotification(FallDetectionService.this);
            handler.postDelayed(this, RETRY_INTERVAL_MS);
        }
    };

    /* ------------------- Cycle de vie ------------------- */

    static boolean isRunning() {
        return running;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        running = true;
        createChannels();
        sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            Sensor accel = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            if (accel != null) {
                sensorManager.registerListener(this, accel, SensorManager.SENSOR_DELAY_UI);
            }
        }
        handler.postDelayed(retryTick, RETRY_INTERVAL_MS);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_STOP.equals(action)) {
            stopMonitoring();
            return START_NOT_STICKY;
        }
        String contact = intent != null ? intent.getStringExtra("contact") : null;
        if (contact != null) FallAlertSms.setContact(this, contact);
        FallAlertSms.setServiceEnabled(this, true);
        startForegroundCompat(buildServiceNotification());
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        cancelCountdownInternal(true);
        handler.removeCallbacksAndMessages(null);
        if (sensorManager != null) {
            try {
                sensorManager.unregisterListener(this);
            } catch (Exception ignored) {
                // Capteur déjà relâché.
            }
        }
        releaseWakeLock();
        FallAlertSms.setServiceEnabled(this, false);
        NotificationManagerCompat.from(this).cancel(NOTIF_SERVICE);
        running = false;
        if (instance == this) instance = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void stopMonitoring() {
        stopForeground(true);
        stopSelf();
    }

    private void startForegroundCompat(Notification notification) {
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(
                NOTIF_SERVICE,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH
            );
        } else {
            startForeground(NOTIF_SERVICE, notification);
        }
    }

    private void createChannels() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm == null) return;
        NotificationChannel service = new NotificationChannel(
            CHANNEL_SERVICE,
            "Détection de chute",
            NotificationManager.IMPORTANCE_LOW
        );
        service.setDescription("Surveillance du capteur de mouvement pendant la course.");
        nm.createNotificationChannel(service);

        NotificationChannel alert = new NotificationChannel(
            CHANNEL_ALERT,
            "Alerte chute",
            NotificationManager.IMPORTANCE_HIGH
        );
        alert.setDescription(
            "Compte à rebours annulable et alerte en cas de chute suspectée."
        );
        alert.enableVibration(true);
        alert.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(alert);
    }

    /* ------------------- Capteur et détection ------------------- */

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event == null || event.values == null || event.values.length < 3) return;
        double x = event.values[0];
        double y = event.values[1];
        double z = event.values[2];
        double g = Math.sqrt(x * x + y * y + z * z);
        long now = SystemClock.elapsedRealtime();

        switch (state) {
            case IDLE:
                if (g < FREEFALL_MAX_G) {
                    state = State.FREEFALL;
                    freefallStartMs = now;
                }
                break;
            case FREEFALL:
                if (g < FREEFALL_MAX_G) break; // chute libre en cours
                if (now - freefallStartMs < FREEFALL_MIN_MS) {
                    state = State.IDLE;
                } else if (g > IMPACT_MIN_G) {
                    enterStill(now);
                } else {
                    state = State.IMPACT_WAIT;
                }
                break;
            case IMPACT_WAIT:
                if (now - freefallStartMs > IMPACT_WINDOW_MS) {
                    state = State.IDLE;
                } else if (g > IMPACT_MIN_G) {
                    enterStill(now);
                }
                break;
            case STILL:
                if (Math.abs(g - GRAVITY) <= STILL_TOLERANCE) {
                    stillSamples++;
                } else {
                    // Mouvement : le calme doit durer 8 s d'affilée.
                    stillStartMs = now;
                    stillSamples = 0;
                }
                if (now - stillStartMs >= STILL_MIN_MS && stillSamples >= STILL_MIN_SAMPLES) {
                    startCountdown();
                }
                break;
            case COUNTDOWN:
            default:
                break;
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        // Sans objet.
    }

    private void enterStill(long now) {
        state = State.STILL;
        stillStartMs = now;
        stillSamples = 0;
    }

    private void startCountdown() {
        state = State.COUNTDOWN;
        countdownCancelled = false;
        acquireWakeLock(90_000L);
        vibrateOneShot(600);
        NotificationManagerCompat.from(this).notify(NOTIF_COUNTDOWN, buildCountdownNotification());
        JSObject data = new JSObject();
        data.put("countdownS", COUNTDOWN_S);
        TrailNativePlugin.emitFallEvent(this, "fallSuspected", data);
        handler.postDelayed(countdownExpire, COUNTDOWN_S * 1000L);
        handler.postDelayed(countdownReminder, 10_000L);
    }

    private void fireAlert() {
        state = State.IDLE;
        handler.removeCallbacks(countdownReminder);
        NotificationManagerCompat.from(this).cancel(NOTIF_COUNTDOWN);
        vibrateAlert();
        FallAlertSms.createAndSendAlert(this);
        NotificationManagerCompat.from(this).notify(NOTIF_ALERT, buildAlertNotification());
        TrailNativePlugin.emitFallAlert(this);
        releaseWakeLock();
    }

    /** Annule le compte à rebours (bouton dans l'appli ou la notification). */
    static void cancelCountdown(Context context) {
        FallDetectionService service = instance;
        if (service != null) {
            service.cancelCountdownInternal(true);
        } else {
            NotificationManagerCompat.from(context).cancel(NOTIF_COUNTDOWN);
            TrailNativePlugin.emitFallEvent(context, "fallCancelled", new JSObject());
        }
    }

    private void cancelCountdownInternal(boolean notifyJs) {
        boolean wasCounting = state == State.COUNTDOWN;
        if (wasCounting) {
            countdownCancelled = true;
            state = State.IDLE;
            stillSamples = 0;
            handler.removeCallbacks(countdownExpire);
            handler.removeCallbacks(countdownReminder);
            NotificationManagerCompat.from(this).cancel(NOTIF_COUNTDOWN);
            releaseWakeLock();
        }
        if (notifyJs && wasCounting) {
            TrailNativePlugin.emitFallEvent(this, "fallCancelled", new JSObject());
        }
    }

    /** Met à jour la notification d'alerte (SMS envoyé ou en attente). */
    static void refreshAlertNotification(Context context) {
        FallDetectionService service = instance;
        if (service == null) return;
        if (FallAlertSms.hasActiveAlert(context)) {
            NotificationManagerCompat.from(context).notify(NOTIF_ALERT, service.buildAlertNotification());
        } else {
            NotificationManagerCompat.from(context).cancel(NOTIF_ALERT);
        }
    }

    /* ------------------- Notifications ------------------- */

    private int pendingIntentFlags() {
        return PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
    }

    private PendingIntent openAppIntent() {
        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(this, 10, open, pendingIntentFlags());
    }

    private PendingIntent actionIntent(String action, int requestCode) {
        Intent intent = new Intent(this, FallActionReceiver.class).setAction(action);
        return PendingIntent.getBroadcast(this, requestCode, intent, pendingIntentFlags());
    }

    private Notification buildServiceNotification() {
        return new NotificationCompat.Builder(this, CHANNEL_SERVICE)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle("Détection de chute active")
            .setContentText("Compte à rebours de 30 s pour annuler avant tout SMS.")
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setOngoing(true)
            .setContentIntent(openAppIntent())
            .build();
    }

    private Notification buildCountdownNotification() {
        PendingIntent open = openAppIntent();
        return new NotificationCompat.Builder(this, CHANNEL_ALERT)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle("Chute détectée ?")
            .setContentText("Alerte SMS dans 30 s. Touchez « Je vais bien » pour annuler.")
            .setStyle(
                new NotificationCompat.BigTextStyle().bigText(
                    "Chute suspectée : un SMS d'alerte partira dans 30 secondes. Si vous êtes en sécurité, annulez."
                )
            )
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setOngoing(true)
            .setFullScreenIntent(open, true)
            .setContentIntent(open)
            .addAction(
                0,
                "Je vais bien",
                actionIntent(FallActionReceiver.ACTION_FALL_CANCEL, 11)
            )
            .build();
    }

    private Notification buildAlertNotification() {
        PendingIntent open = openAppIntent();
        JSObject alert = FallAlertSms.toJsAlert(this);
        String message = alert != null ? alert.getString("message", "") : "";
        String smsState = "Aucun SMS envoyé";
        if (alert != null) {
            boolean sent = alert.getBoolean("sent", false);
            boolean queued = alert.getBoolean("queued", false);
            if (sent) smsState = "SMS envoyé au contact d'urgence";
            else if (queued) smsState = "SMS en attente de réseau";
            else smsState = "SMS non envoyé : prévenez les secours";
        }
        return new NotificationCompat.Builder(this, CHANNEL_ALERT)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle("Alerte chute")
            .setContentText(smsState)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(message))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setFullScreenIntent(open, true)
            .setContentIntent(open)
            .addAction(
                0,
                "Je vais bien",
                actionIntent(FallActionReceiver.ACTION_FALL_ACK, 12)
            )
            .build();
    }

    /* ------------------- Vibration et veille ------------------- */

    private Vibrator vibrator() {
        if (Build.VERSION.SDK_INT >= 31) {
            VibratorManager manager = (VibratorManager) getSystemService(
                Context.VIBRATOR_MANAGER_SERVICE
            );
            return manager != null ? manager.getDefaultVibrator() : null;
        }
        return (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
    }

    private void vibrateOneShot(long ms) {
        try {
            Vibrator v = vibrator();
            if (v == null) return;
            v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
        } catch (Exception ignored) {
            // Vibration indisponible sur cet appareil.
        }
    }

    private void vibrateAlert() {
        try {
            Vibrator v = vibrator();
            if (v == null) return;
            v.vibrate(VibrationEffect.createWaveform(new long[] { 0, 700, 300, 700, 300, 1200 }, -1));
        } catch (Exception ignored) {
            // Vibration indisponible sur cet appareil.
        }
    }

    private void acquireWakeLock(long timeoutMs) {
        try {
            if (wakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "TrailNavigator:fall");
                }
            }
            if (wakeLock != null && !wakeLock.isHeld()) wakeLock.acquire(timeoutMs);
        } catch (Exception ignored) {
            // Sans verrou, le compte à rebours reste affiché par la notification.
        }
    }

    private void releaseWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        } catch (Exception ignored) {
            // Déjà relâché.
        }
    }
}
