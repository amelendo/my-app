// Envoie les sorties en attente au démarrage, à la connexion et au retour du réseau.
import { useEffect } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { syncPendingRuns } from "@/lib/pendingRuns";

export function usePendingSync() {
  const { user } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    const sync = () => {
      syncPendingRuns(userId)
        .then(({ sent }) => {
          if (sent > 0) {
            toast.success(
              sent === 1
                ? "Une sortie en attente a été envoyée."
                : `${sent} sorties en attente ont été envoyées.`
            );
          }
        })
        .catch((err) => console.warn("Envoi des sorties impossible :", err));
    };
    sync();
    window.addEventListener("online", sync);
    return () => window.removeEventListener("online", sync);
  }, [userId]);
}
