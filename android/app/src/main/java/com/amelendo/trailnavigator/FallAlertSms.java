package com.amelendo.trailnavigator;

import android.Manifest;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.telephony.SmsManager;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.Locale;
import org.json.JSONObject;

/**
 * Alerte de chute côté téléphone : rédaction du SMS (même texte que
 * src/core/fall.ts), envoi au contact d'urgence, file d'attente si le réseau
 * ou le SMS échoue, et état persistant pour l'écran d'urgence.
 * Aucun appel téléphonique n'est jamais passé automatiquement.
 */
final class FallAlertSms {

    static final String ACTION_SMS_SENT = "com.amelendo.trailnavigator.SMS_SENT";
    private static final String PREFS = "trail_emergency";
    private static final long RETRY_STUCK_MS = 60_000L;

    private FallAlertSms() {}

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /* ------------------- Contact et position ------------------- */

    static void setContact(Context context, String contact) {
        prefs(context).edit().putString("contact", contact == null ? "" : contact).apply();
    }

    static void setServiceEnabled(Context context, boolean enabled) {
        prefs(context).edit().putBoolean("service_enabled", enabled).apply();
    }

    static boolean serviceEnabled(Context context) {
        return prefs(context).getBoolean("service_enabled", false);
    }

    static boolean hasSmsPermission(Context context) {
        if (context == null) return false;
        return (
            ContextCompat.checkSelfPermission(context, Manifest.permission.SEND_SMS) ==
            PackageManager.PERMISSION_GRANTED
        );
    }

    static boolean hasActiveAlert(Context context) {
        return prefs(context).getBoolean("alert_active", false);
    }

    /** Dernière position connue transmise par l'application (pour le SMS). */
    static void saveSafetyPosition(
        Context context,
        double lat,
        double lon,
        Double accuracyM,
        long timeMs
    ) {
        prefs(context)
            .edit()
            .putBoolean("pos_valid", true)
            .putString("pos_lat", Double.toString(lat))
            .putString("pos_lon", Double.toString(lon))
            .putString("pos_acc", accuracyM == null ? "" : Double.toString(accuracyM))
            .putLong("pos_time", timeMs)
            .apply();
    }

    /* ------------------- Message et validation ------------------- */

    /** Retire espaces et séparateurs usuels d'un numéro de téléphone. */
    static String normalizePhone(String raw) {
        return raw == null ? "" : raw.replaceAll("[\\s.\\-()]", "");
    }

    /** Même règle que isValidPhoneNumber (src/core/fall.ts). */
    static boolean isValidPhone(String raw) {
        return normalizePhone(raw).matches("\\+?\\d{6,15}");
    }

    static String formatDate(long timeMs) {
        SimpleDateFormat fmt = new SimpleDateFormat("dd/MM/yyyy 'à' HH:mm", Locale.FRANCE);
        return fmt.format(new Date(timeMs));
    }

    static String buildMessage(
        boolean hasPosition,
        double lat,
        double lon,
        Double accuracyM,
        long timeMs
    ) {
        StringBuilder sb = new StringBuilder();
        sb.append("ALERTE CHUTE - Trail Navigator\n");
        sb.append("Chute détectée le ").append(formatDate(timeMs)).append(".\n");
        if (hasPosition) {
            String latText = String.format(Locale.US, "%.5f", lat);
            String lonText = String.format(Locale.US, "%.5f", lon);
            String acc = accuracyM != null
                ? " (±" + Math.round(accuracyM) + " m)"
                : "";
            sb
                .append("Position : ")
                .append(latText)
                .append(", ")
                .append(lonText)
                .append(acc)
                .append("\n");
            sb
                .append("Carte : https://maps.google.com/?q=")
                .append(latText)
                .append(",")
                .append(lonText)
                .append("\n");
        } else {
            sb.append("Position : indisponible (GPS perdu).\n");
        }
        sb.append("Je ne réponds pas à l'alerte. Prévenez les secours (112).");
        return sb.toString();
    }

    /* ------------------- Création et envoi ------------------- */

    private static double parseDouble(String value, double fallback) {
        if (value == null || value.isEmpty()) return fallback;
        try {
            return Double.parseDouble(value);
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    private static Double parseNullableDouble(String value) {
        if (value == null || value.isEmpty()) return null;
        try {
            return Double.valueOf(value);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /** Enregistre l'alerte puis tente l'envoi du SMS. */
    static synchronized void createAndSendAlert(Context context) {
        Context app = context.getApplicationContext();
        SharedPreferences p = prefs(app);
        boolean hasPos = p.getBoolean("pos_valid", false);
        double lat = parseDouble(p.getString("pos_lat", ""), 0);
        double lon = parseDouble(p.getString("pos_lon", ""), 0);
        Double acc = parseNullableDouble(p.getString("pos_acc", ""));
        long now = System.currentTimeMillis();
        String contact = p.getString("contact", "");
        String message = buildMessage(hasPos, lat, lon, acc, now);

        p
            .edit()
            .putBoolean("alert_active", true)
            .putLong("alert_time", now)
            .putBoolean("alert_has_pos", hasPos)
            .putString("alert_lat", Double.toString(lat))
            .putString("alert_lon", Double.toString(lon))
            .putString("alert_acc", acc == null ? "" : Double.toString(acc))
            .putString("alert_contact", contact)
            .putString("alert_message", message)
            .putBoolean("alert_sent", false)
            .putBoolean("alert_queued", false)
            .putInt("sms_pending_parts", 0)
            .putBoolean("sms_failed", false)
            .putLong("sms_attempt_at", 0L)
            .apply();

        sendAlertSms(app);
    }

    @SuppressWarnings("deprecation")
    private static SmsManager smsManager(Context context) {
        if (Build.VERSION.SDK_INT >= 31) {
            SmsManager manager = context.getSystemService(SmsManager.class);
            if (manager != null) return manager;
        }
        return SmsManager.getDefault();
    }

    /**
     * Envoie le SMS de l'alerte active s'il est autorisé et possible.
     * En cas d'échec, l'alerte reste en file d'attente (alert_queued).
     */
    static synchronized boolean sendAlertSms(Context context) {
        Context app = context.getApplicationContext();
        SharedPreferences p = prefs(app);
        if (!p.getBoolean("alert_active", false)) return false;
        if (p.getBoolean("alert_sent", false)) return true;

        String contact = normalizePhone(p.getString("alert_contact", ""));
        String message = p.getString("alert_message", "");
        if (!hasSmsPermission(app) || !isValidPhone(contact) || message.isEmpty()) {
            p.edit().putBoolean("alert_queued", false).apply();
            return false;
        }

        try {
            SmsManager sms = smsManager(app);
            ArrayList<String> parts = sms.divideMessage(message);
            if (parts == null || parts.isEmpty()) {
                p.edit().putBoolean("alert_queued", false).apply();
                return false;
            }
            ArrayList<PendingIntent> sentIntents = new ArrayList<>();
            for (int i = 0; i < parts.size(); i++) {
                Intent sent = new Intent(app, FallActionReceiver.class).setAction(ACTION_SMS_SENT);
                int flags = PendingIntent.FLAG_ONE_SHOT | PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
                sentIntents.add(PendingIntent.getBroadcast(app, 2000 + i, sent, flags));
            }
            p
                .edit()
                .putInt("sms_pending_parts", parts.size())
                .putBoolean("sms_failed", false)
                .putBoolean("alert_queued", true)
                .putLong("sms_attempt_at", System.currentTimeMillis())
                .apply();
            sms.sendMultipartTextMessage(contact, null, parts, sentIntents, null);
            return true;
        } catch (Exception e) {
            p
                .edit()
                .putBoolean("alert_queued", true)
                .putInt("sms_pending_parts", 0)
                .apply();
            return false;
        }
    }

    /** Résultat d'envoi d'un segment SMS (broadcast SMS_SENT). */
    static synchronized void onSmsResult(Context context, int resultCode) {
        SharedPreferences p = prefs(context);
        if (!p.getBoolean("alert_active", false)) return;
        int pending = p.getInt("sms_pending_parts", 0);
        if (pending > 0) pending--;
        boolean failed = p.getBoolean("sms_failed", false) || resultCode != Activity.RESULT_OK;
        SharedPreferences.Editor editor = p
            .edit()
            .putInt("sms_pending_parts", pending)
            .putBoolean("sms_failed", failed);
        if (pending == 0) {
            editor.putBoolean("alert_sent", !failed);
            editor.putBoolean("alert_queued", failed);
        }
        editor.apply();
    }

    /** Nouvelle tentative si un SMS est en attente (réseau revenu, etc.). */
    static synchronized void retryIfQueued(Context context) {
        Context app = context.getApplicationContext();
        SharedPreferences p = prefs(app);
        if (!p.getBoolean("alert_active", false)) return;
        if (p.getBoolean("alert_sent", false)) return;
        if (!p.getBoolean("alert_queued", false)) return;
        int pending = p.getInt("sms_pending_parts", 0);
        if (pending > 0) {
            long attemptAt = p.getLong("sms_attempt_at", 0L);
            if (System.currentTimeMillis() - attemptAt < RETRY_STUCK_MS) return;
            p.edit().putInt("sms_pending_parts", 0).apply();
        }
        sendAlertSms(app);
    }

    /** L'utilisateur va bien : l'alerte est effacée. */
    static synchronized void acknowledge(Context context) {
        prefs(context)
            .edit()
            .putBoolean("alert_active", false)
            .putBoolean("alert_queued", false)
            .putInt("sms_pending_parts", 0)
            .apply();
    }

    /* ------------------- Vers JavaScript ------------------- */

    static JSObject toJsAlert(Context context) {
        SharedPreferences p = prefs(context.getApplicationContext());
        if (!p.getBoolean("alert_active", false)) return null;
        JSObject out = new JSObject();
        boolean hasPos = p.getBoolean("alert_has_pos", false);
        out.put(
            "lat",
            (Object) (hasPos ? Double.valueOf(parseDouble(p.getString("alert_lat", ""), 0)) : JSONObject.NULL)
        );
        out.put(
            "lon",
            (Object) (hasPos ? Double.valueOf(parseDouble(p.getString("alert_lon", ""), 0)) : JSONObject.NULL)
        );
        Double acc = hasPos ? parseNullableDouble(p.getString("alert_acc", "")) : null;
        out.put("accuracyM", (Object) (acc != null ? acc : JSONObject.NULL));
        out.put("timeMs", p.getLong("alert_time", 0L));
        out.put("contact", p.getString("alert_contact", ""));
        out.put("message", p.getString("alert_message", ""));
        out.put("sent", p.getBoolean("alert_sent", false));
        out.put("queued", p.getBoolean("alert_queued", false));
        return out;
    }
}
