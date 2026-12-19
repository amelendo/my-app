// Fin de course : met la sortie à l'abri sur le téléphone, puis tente l'envoi.
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import type { FinishedSession } from "@/hooks/useTracker";
import { syncPendingRuns } from "@/lib/pendingRuns";
import { isSupabaseConfigured } from "@/lib/supabase";
import { addPendingRun, endSession } from "@/lib/trackStore";

export function useRunSave() {
  const { session } = useAuth();

  return async (finished: FinishedSession, baseName: string) => {
    const { points, distanceKm, elevationM, movingMs } = finished;
    if (points.length < 2) {
      await endSession(); // rien d'exploitable à garder
      return;
    }

    const now = new Date();
    const dateStr = now.toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
    const timeStr = now.toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });
    const userId = session?.user.id ?? null;

    // 1. Écrire la sortie sur le téléphone. La session en cours n'est effacée
    //    qu'ensuite : à tout instant, une copie existe.
    try {
      await addPendingRun(
        {
          id: crypto.randomUUID(),
          name: `${baseName} – ${dateStr} ${timeStr}`,
          startedAt: finished.startedAtMs,
          durationS: Math.round(movingMs / 1000), // hors pauses
          distanceKm,
          elevationM,
          points,
        },
        userId
      );
      await endSession();
    } catch (err) {
      console.error(err);
      toast.error(
        "La sortie n'a pas pu être gardée sur le téléphone. Exportez le GPX maintenant."
      );
      return;
    }

    // 2. Tenter l'envoi sur le compte. Un échec n'est pas une perte.
    if (!userId) {
      toast.info(
        isSupabaseConfigured
          ? "Sortie gardée sur ce téléphone. Connectez-vous pour l'envoyer sur votre compte."
          : "Sortie gardée sur ce téléphone."
      );
      return;
    }
    try {
      const { failed } = await syncPendingRuns(userId);
      if (failed === 0) {
        toast.success("Sortie enregistrée dans « Mes sorties ».");
        return;
      }
    } catch (err) {
      console.error(err);
    }
    toast.warning(
      "Envoi impossible. La sortie est gardée sur ce téléphone et partira au retour du réseau."
    );
  };
}
