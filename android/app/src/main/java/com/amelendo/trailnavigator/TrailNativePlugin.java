package com.amelendo.trailnavigator;

import android.Manifest;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.OpenableColumns;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.location.LocationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.json.JSONObject;

/**
 * Greffon maison : état des autorisations Android utiles à l'enregistrement
 * écran éteint, raccourcis vers les réglages, lecture d'un GPX ouvert depuis
 * une autre application, détection de chute et alerte SMS d'urgence.
 */
@CapacitorPlugin(
    name = "TrailNative",
    permissions = {
        @Permission(
            alias = "location",
            strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }
        ),
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }),
        @Permission(alias = "sms", strings = { Manifest.permission.SEND_SMS })
    }
)
public class TrailNativePlugin extends Plugin {

    private static final int MAX_GPX_BYTES = 5 * 1024 * 1024;
    private static final String DEFAULT_GPX_NAME = "trace.gpx";

    private static WeakReference<TrailNativePlugin> sInstance;

    private final Object gpxLock = new Object();
    private String pendingName;
    private String pendingContent;

    @Override
    public void load() {
        super.load();
        sInstance = new WeakReference<>(this);
    }

    @Override
    protected void handleOnDestroy() {
        TrailNativePlugin current = sInstance != null ? sInstance.get() : null;
        if (current == this) sInstance = null;
        super.handleOnDestroy();
    }

    /** Envoie un événement au JavaScript depuis le service (fil principal). */
    static void emitFallEvent(Context context, String event, JSObject data) {
        TrailNativePlugin plugin = sInstance != null ? sInstance.get() : null;
        if (plugin == null || plugin.getBridge() == null) return;
        plugin.getBridge().executeOnMainThread(() -> {
            try {
                plugin.notifyListeners(event, data);
            } catch (Exception ignored) {
                // Pont WebView indisponible : l'état reste lisible via getEmergencyState.
            }
        });
    }

    /** Prévient l'interface qu'une alerte de chute est active ou mise à jour. */
    static void emitFallAlert(Context context) {
        if (context == null) return;
        JSObject alert = FallAlertSms.toJsAlert(context);
        if (alert != null) emitFallEvent(context, "fallAlert", alert);
    }

    private static final class GpxFile {

        final String name;
        final String content;

        GpxFile(String name, String content) {
            this.name = name;
            this.content = content;
        }
    }

    /* ------------------- GPX entrant ------------------- */

    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (intent == null || getContext() == null || getBridge() == null) return;
        if (!Intent.ACTION_VIEW.equals(intent.getAction())) return;
        final Uri uri = intent.getData();
        if (uri == null) return;
        String scheme = uri.getScheme();
        if (!"content".equals(scheme) && !"file".equals(scheme)) return;

        final Context context = getContext().getApplicationContext();
        final String mime = intent.getType();
        // La lecture disque se fait hors du fil principal.
        getBridge()
            .execute(() -> {
                GpxFile gpx = readGpx(context, uri, mime);
                if (gpx == null) return;
                synchronized (gpxLock) {
                    pendingName = gpx.name;
                    pendingContent = gpx.content;
                }
                getBridge().executeOnMainThread(() -> notifyListeners("gpxOpened", new JSObject()));
            });
    }

    private static InputStream openStream(Context context, Uri uri) throws IOException {
        if ("file".equals(uri.getScheme())) {
            String path = uri.getPath();
            return path == null ? null : new FileInputStream(path);
        }
        ContentResolver resolver = context.getContentResolver();
        return resolver.openInputStream(uri);
    }

    private static String displayName(Context context, Uri uri) {
        String name = null;
        if ("content".equals(uri.getScheme())) {
            try (
                Cursor cursor = context
                    .getContentResolver()
                    .query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)
            ) {
                if (cursor != null && cursor.moveToFirst()) {
                    int index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (index >= 0) name = cursor.getString(index);
                }
            } catch (Exception ignored) {
                // Nom inconnu : on se rabat sur le segment de l'URI.
            }
        }
        if (name == null || name.trim().isEmpty()) {
            name = uri.getLastPathSegment();
        }
        return name;
    }

    private static GpxFile readGpx(Context context, Uri uri, String mime) {
        String name = displayName(context, uri);
        boolean namedGpx = name != null && name.toLowerCase(Locale.ROOT).endsWith(".gpx");
        boolean typedGpx = mime != null && "application/gpx+xml".equalsIgnoreCase(mime);
        if (!namedGpx && !typedGpx) return null;
        if (name == null || name.trim().isEmpty()) name = DEFAULT_GPX_NAME;

        try (InputStream in = openStream(context, uri)) {
            if (in == null) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int total = 0;
            int read;
            while ((read = in.read(buffer)) != -1) {
                total += read;
                if (total > MAX_GPX_BYTES) return null;
                out.write(buffer, 0, read);
            }
            String content = new String(out.toByteArray(), StandardCharsets.UTF_8);
            // Filtre de sécurité : un fichier binaire renommé .gpx est ignoré.
            if (!content.contains("<gpx")) return null;
            return new GpxFile(name, content);
        } catch (Exception e) {
            return null;
        }
    }

    @PluginMethod
    public void getPendingGpx(PluginCall call) {
        String name;
        String content;
        synchronized (gpxLock) {
            name = pendingName;
            content = pendingContent;
            pendingName = null;
            pendingContent = null;
        }
        if (content == null) {
            call.resolve();
            return;
        }
        JSObject result = new JSObject();
        result.put("name", name != null ? name : DEFAULT_GPX_NAME);
        result.put("content", content);
        call.resolve(result);
    }

    /* ------------------- Itinéraire vers le départ ------------------- */

    @PluginMethod
    public void openDirections(PluginCall call) {
        Double lat = call.getDouble("lat");
        Double lon = call.getDouble("lon");
        if (
            lat == null ||
            lon == null ||
            Double.isNaN(lat) ||
            Double.isNaN(lon) ||
            Double.isInfinite(lat) ||
            Double.isInfinite(lon)
        ) {
            call.reject("Coordonnées manquantes.");
            return;
        }
        Context context = getContext();
        if (context == null) {
            call.reject("Contexte Android indisponible.");
            return;
        }
        String url = String.format(
            Locale.US,
            "https://www.google.com/maps/dir/?api=1&destination=%.6f,%.6f",
            lat,
            lon
        );
        // Google Maps installé : l'itinéraire s'ouvre directement dans l'application.
        try {
            Intent maps = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            maps.setPackage("com.google.android.apps.maps");
            maps.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(maps);
            call.resolve();
            return;
        } catch (Exception ignored) {
            // Google Maps absent : on tente le lien d'itinéraire ailleurs.
        }
        try {
            Intent web = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            web.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(web);
            call.resolve();
        } catch (Exception e) {
            call.reject("Aucune application de cartes pour ouvrir l'itinéraire.", e);
        }
    }

    /* ------------------- Autorisations et réglages ------------------- */

    private JSObject buildStatus() {
        JSObject status = new JSObject();
        status.put("location", locationPermission());
        status.put("locationEnabled", isLocationEnabled());
        status.put("notifications", areNotificationsGranted() ? "granted" : "denied");
        status.put("batteryUnrestricted", isBatteryUnrestricted());
        return status;
    }

    private String locationPermission() {
        Context context = getContext();
        if (
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        ) {
            return "precise";
        }
        if (
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        ) {
            return "approximate";
        }
        return "denied";
    }

    private boolean isLocationEnabled() {
        try {
            LocationManager manager = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
            return manager != null && LocationManagerCompat.isLocationEnabled(manager);
        } catch (Exception e) {
            return false;
        }
    }

    private boolean areNotificationsGranted() {
        Context context = getContext();
        try {
            if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return false;
        } catch (Exception ignored) {
            // Certains appareils ne répondent pas : on se fie à la permission.
        }
        if (Build.VERSION.SDK_INT < 33) return true;
        return (
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED
        );
    }

    private boolean isBatteryUnrestricted() {
        PowerManager manager = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        return manager != null && manager.isIgnoringBatteryOptimizations(getContext().getPackageName());
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(buildStatus());
    }

    @PluginMethod
    public void requestLocation(PluginCall call) {
        if ("precise".equals(locationPermission())) {
            call.resolve(buildStatus());
            return;
        }
        requestPermissionForAlias("location", call, "locationPermissionCallback");
    }

    @PermissionCallback
    private void locationPermissionCallback(PluginCall call) {
        call.resolve(buildStatus());
    }

    @PluginMethod
    public void requestNotifications(PluginCall call) {
        boolean canAsk =
            Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED;
        if (!canAsk) {
            call.resolve(buildStatus());
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationsPermissionCallback");
    }

    @PermissionCallback
    private void notificationsPermissionCallback(PluginCall call) {
        call.resolve(buildStatus());
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        openSettings(
            call,
            new Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.fromParts("package", getContext().getPackageName(), null)
            )
        );
    }

    @PluginMethod
    public void openLocationSettings(PluginCall call) {
        openSettings(call, new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS));
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        openSettings(call, new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
    }

    private void openSettings(PluginCall call, Intent intent) {
        try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Réglages Android indisponibles sur cet appareil.", e);
        }
    }

    /* ------------------- Détection de chute et SMS ------------------- */

    private String smsPermission() {
        return FallAlertSms.hasSmsPermission(getContext()) ? "granted" : "denied";
    }

    @PluginMethod
    public void requestSms(PluginCall call) {
        Context context = getContext();
        if (FallAlertSms.hasSmsPermission(context) || getActivity() == null) {
            JSObject result = new JSObject();
            result.put("smsPermission", smsPermission());
            call.resolve(result);
            return;
        }
        requestPermissionForAlias("sms", call, "smsPermissionCallback");
    }

    @PermissionCallback
    private void smsPermissionCallback(PluginCall call) {
        JSObject result = new JSObject();
        result.put("smsPermission", smsPermission());
        call.resolve(result);
    }

    @PermissionCallback
    private void smsForFallCallback(PluginCall call) {
        call.resolve(startFallResult());
    }

    private JSObject startFallResult() {
        JSObject result = new JSObject();
        result.put("started", true);
        result.put("smsPermission", smsPermission());
        return result;
    }

    private void startFallService(Context context, String contact) {
        Intent intent = new Intent(context, FallDetectionService.class)
            .setAction(FallDetectionService.ACTION_START)
            .putExtra("contact", contact == null ? "" : contact);
        try {
            ContextCompat.startForegroundService(context, intent);
        } catch (Exception e) {
            try {
                context.startService(intent);
            } catch (Exception ignored) {
                // Service refusé par le système : l'alerte reste visible dans l'appli.
            }
        }
    }

    @PluginMethod
    public void startFallDetection(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("Contexte Android indisponible.");
            return;
        }
        String contact = call.getString("contact", "");
        FallAlertSms.setContact(context, contact);
        startFallService(context, contact);
        if (!FallAlertSms.hasSmsPermission(context) && getActivity() != null) {
            // Le service démarre tout de suite ; le SMS partira si l'autorisation est accordée.
            requestPermissionForAlias("sms", call, "smsForFallCallback");
            return;
        }
        call.resolve(startFallResult());
    }

    @PluginMethod
    public void stopFallDetection(PluginCall call) {
        Context context = getContext();
        try {
            context.stopService(new Intent(context, FallDetectionService.class));
        } catch (Exception ignored) {
            // Service déjà arrêté.
        }
        call.resolve();
    }

    @PluginMethod
    public void updateSafetyPosition(PluginCall call) {
        Context context = getContext();
        Double lat = call.getDouble("lat");
        Double lon = call.getDouble("lon");
        if (context == null || lat == null || lon == null) {
            call.reject("Position manquante.");
            return;
        }
        Double accuracyM = call.getDouble("accuracyM");
        Long timeMs = call.getLong("timeMs");
        FallAlertSms.saveSafetyPosition(
            context,
            lat,
            lon,
            accuracyM,
            timeMs != null ? timeMs : System.currentTimeMillis()
        );
        final Context app = context.getApplicationContext();
        if (getBridge() != null) {
            getBridge().execute(() -> FallAlertSms.retryIfQueued(app));
        }
        call.resolve();
    }

    @PluginMethod
    public void cancelFallAlert(PluginCall call) {
        FallDetectionService.cancelCountdown(getContext());
        call.resolve();
    }

    @PluginMethod
    public void acknowledgeEmergency(PluginCall call) {
        Context context = getContext();
        FallAlertSms.acknowledge(context);
        FallDetectionService.refreshAlertNotification(context);
        call.resolve();
    }

    @PluginMethod
    public void getEmergencyState(PluginCall call) {
        Context context = getContext();
        FallAlertSms.retryIfQueued(context);
        JSObject state = new JSObject();
        state.put(
            "fallEnabled",
            FallDetectionService.isRunning() || FallAlertSms.serviceEnabled(context)
        );
        state.put("smsPermission", smsPermission());
        JSObject alert = FallAlertSms.toJsAlert(context);
        state.put("alert", (Object) (alert != null ? alert : JSONObject.NULL));
        call.resolve(state);
    }
}
