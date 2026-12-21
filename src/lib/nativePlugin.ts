// Pont vers le greffon Android maison (autorisations, réglages, GPX,
// détection de chute et alerte SMS).
import {
  Capacitor,
  registerPlugin,
  type PluginListenerHandle,
} from "@capacitor/core";
import type { NativeStatus } from "@/core/nativeStatus";

export interface PendingGpx {
  name: string;
  content: string;
}

export type SmsPermission = "granted" | "denied";

/** Alerte de chute enregistrée par le service Android. */
export interface EmergencyAlert {
  lat: number | null;
  lon: number | null;
  accuracyM: number | null;
  timeMs: number;
  contact: string;
  message: string;
  sent: boolean;
  queued: boolean; // SMS en file d'attente (réseau/SMS indisponible)
}

export interface EmergencyState {
  fallEnabled: boolean;
  smsPermission: SmsPermission;
  alert?: EmergencyAlert | null;
}

export interface FallSuspectedEvent {
  countdownS: number;
}

export interface FallAlertEvent {
  contact: string;
  message: string;
  sent: boolean;
  queued: boolean;
  lat?: number | null;
  lon?: number | null;
  accuracyM?: number | null;
  timeMs?: number;
}

export interface TrailNativePlugin {
  getStatus(): Promise<NativeStatus>;
  requestLocation(): Promise<NativeStatus>;
  requestNotifications(): Promise<NativeStatus>;
  requestSms(): Promise<{ smsPermission: SmsPermission }>;
  openAppSettings(): Promise<void>;
  openLocationSettings(): Promise<void>;
  openBatterySettings(): Promise<void>;
  getPendingGpx(): Promise<PendingGpx | null | undefined>;
  openDirections(options: { lat: number; lon: number }): Promise<void>;
  startFallDetection(options: {
    contact: string;
  }): Promise<{ started: boolean; smsPermission: SmsPermission }>;
  stopFallDetection(): Promise<void>;
  updateSafetyPosition(position: {
    lat: number;
    lon: number;
    accuracyM: number;
    timeMs: number;
  }): Promise<void>;
  cancelFallAlert(): Promise<void>;
  acknowledgeEmergency(): Promise<void>;
  getEmergencyState(): Promise<EmergencyState>;
  addListener(
    eventName: "gpxOpened",
    listener: () => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "fallSuspected",
    listener: (event: FallSuspectedEvent) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "fallCancelled",
    listener: () => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "fallAlert",
    listener: (event: FallAlertEvent) => void
  ): Promise<PluginListenerHandle>;
}

const plugin = registerPlugin<TrailNativePlugin>("TrailNative");

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/** Greffon natif disponible uniquement dans l'APK Android. */
export function trailNative(): TrailNativePlugin | null {
  return Capacitor.isNativePlatform() ? plugin : null;
}
