package com.amelendo.trailnavigator;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Actions de l'alerte de chute : annulation du compte à rebours (« Je vais
 * bien »), acquittement d'une alerte envoyée, et résultat d'envoi SMS.
 */
public class FallActionReceiver extends BroadcastReceiver {

    static final String ACTION_FALL_CANCEL = "com.amelendo.trailnavigator.ACTION_FALL_CANCEL";
    static final String ACTION_FALL_ACK = "com.amelendo.trailnavigator.ACTION_FALL_ACK";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        String action = intent.getAction();
        if (ACTION_FALL_CANCEL.equals(action)) {
            FallDetectionService.cancelCountdown(context);
        } else if (ACTION_FALL_ACK.equals(action)) {
            FallAlertSms.acknowledge(context);
            FallDetectionService.refreshAlertNotification(context);
        } else if (FallAlertSms.ACTION_SMS_SENT.equals(action)) {
            FallAlertSms.onSmsResult(context, getResultCode());
            FallDetectionService.refreshAlertNotification(context);
            TrailNativePlugin.emitFallAlert(context);
        }
    }
}
