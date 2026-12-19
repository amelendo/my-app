// État des autorisations Android utiles à l'enregistrement écran éteint.
export type NativeLocationPermission = "precise" | "approximate" | "denied";
export type NativeNotificationPermission = "granted" | "denied";

export interface NativeStatus {
  location: NativeLocationPermission;
  locationEnabled: boolean; // localisation du téléphone (GPS) activée
  notifications: NativeNotificationPermission;
  batteryUnrestricted: boolean; // optimisation de batterie désactivée
}

/** Le départ exige une position précise et le GPS du téléphone allumé. */
export function canStartCourse(status: NativeStatus): boolean {
  return status.location === "precise" && status.locationEnabled;
}

/** Vrai quand notification et batterie sont aussi réglées. */
export function allPermissionsReady(status: NativeStatus): boolean {
  return (
    canStartCourse(status) &&
    status.notifications === "granted" &&
    status.batteryUnrestricted
  );
}
