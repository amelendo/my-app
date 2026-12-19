import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Mountain,
  Play,
  Radio,
} from "lucide-react";
import TrackUploader from "@/components/TrackUploader";
import MapView from "@/components/MapView";
import TrackStats from "@/components/TrackStats";
import { Button } from "@/components/ui/button";
import { useIncomingGpx } from "@/hooks/useIncomingGpx";
import { parseGPX, GPXTrack, TrackPoint } from "@/utils/gpxParser";
import {
  saveReferenceTrack,
  loadReferenceTrack,
  clearReferenceTrack,
  getActiveSession,
  endSession,
} from "@/lib/trackStore";
import { toast } from "sonner";
import heroImage from "@/assets/hero-trail.jpg";

// Référence stable : évite de réinitialiser la carte à chaque rendu en mode libre
const EMPTY_POINTS: TrackPoint[] = [];

const Index = () => {
  const [currentTrack, setCurrentTrack] = useState<GPXTrack | null>(null);
  const [freeRun, setFreeRun] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [recover, setRecover] = useState<{
    points: TrackPoint[];
    freeMode: boolean;
  } | null>(null);
  const [resumeInitial, setResumeInitial] = useState<TrackPoint[] | undefined>();

  // Détecte une course interrompue (app tuée/suspendue) au lancement
  useEffect(() => {
    getActiveSession()
      .then((s) => {
        if (s) setRecover(s);
      })
      .catch(() => {});
  }, []);

  const acceptRecovery = () => {
    if (!recover) return;
    setResumeInitial(recover.points);
    // Sortie libre, ou trace de référence introuvable : reprise sans trace.
    // La trace importée reste sur le téléphone.
    if (recover.freeMode || (!restoring && !currentTrack)) {
      setCurrentTrack(null);
      setFreeRun(true);
    }
    setRecover(null);
  };

  const dismissRecovery = () => {
    void endSession();
    setRecover(null);
  };

  // Au démarrage : recharge la trace importée depuis IndexedDB
  useEffect(() => {
    let cancelled = false;
    loadReferenceTrack()
      .then((track) => {
        if (!cancelled && track) {
          setCurrentTrack(track);
          toast.info(`Trace « ${track.name} » restaurée`);
        }
      })
      .catch((err) => console.warn("Restauration de la trace impossible :", err))
      .finally(() => {
        if (!cancelled) setRestoring(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadGpx = (content: string) => {
    try {
      const track = parseGPX(content);
      // Une trace importée remplace la trace de référence ou la sortie libre.
      setCurrentTrack(track);
      setFreeRun(false);
      setResumeInitial(undefined);
      void saveReferenceTrack(track);
      toast.success(`Trace « ${track.name} » chargée !`);
    } catch (error) {
      toast.error("Échec de lecture du fichier GPX. Vérifiez le format.");
      console.error(error);
    }
  };

  // Fichier GPX ouvert depuis Android (mail, gestionnaire de fichiers).
  useIncomingGpx((gpx) => loadGpx(gpx.content));

  const handleFileUpload = async (file: File) => {
    try {
      loadGpx(await file.text());
    } catch (error) {
      toast.error("Échec de lecture du fichier GPX. Vérifiez le format.");
      console.error(error);
    }
  };

  const handleReset = () => {
    setCurrentTrack(null);
    setFreeRun(false);
    setResumeInitial(undefined); // ne pas reprendre deux fois la même sortie
    void clearReferenceTrack();
  };

  const showMap = currentTrack || freeRun;

  const recoveryBanner = recover && (
    <div className="mb-6 flex items-start gap-3 rounded-2xl border border-accent/40 bg-accent/10 p-4 shadow-soft animate-rise-in">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent-ink">
        <AlertTriangle className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Sortie interrompue détectée</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Une course n'a pas été arrêtée correctement. Vous pouvez la
          reprendre pour ne pas perdre le tracé déjà enregistré.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={acceptRecovery}>
            Reprendre la sortie
          </Button>
          <Button size="sm" variant="ghost" onClick={dismissRecovery}>
            Ignorer
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      {!showMap && (
        <header className="relative overflow-hidden">
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url(${heroImage})` }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-brand/95 via-brand/75 to-background" />
          <div className="relative container mx-auto flex flex-col items-center px-4 pb-10 pt-10 text-center sm:pb-14 sm:pt-14">
            <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
              <Radio className="h-3.5 w-3.5 text-accent" />
              Navigation GPS sur les sentiers
            </span>
            <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-accent to-amber-300 text-accent-foreground shadow-lift ring-1 ring-inset ring-white/30">
              <Mountain className="h-9 w-9" />
            </span>
            <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
              Trail Navigator
            </h1>
            <p className="mt-3 max-w-xl text-base text-white/85 sm:text-lg">
              Importez vos traces GPX et naviguez au GPS en temps réel sur les
              sentiers.
            </p>
          </div>
        </header>
      )}

      {showMap ? (
        <main className="container mx-auto max-w-3xl px-4 pb-16 pt-6 sm:pt-8">
          {recoveryBanner}
          <div className="space-y-5 animate-fade-in">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-ink">
                {currentTrack ? "Trace chargée" : "Enregistrement libre"}
              </p>
              <h2 className="mt-1 truncate text-2xl font-bold tracking-tight sm:text-3xl">
                {currentTrack ? currentTrack.name : "Sortie libre"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {currentTrack
                  ? "Suivez votre position en temps réel pendant votre course"
                  : "Enregistrez votre parcours au fil de votre sortie"}
              </p>
            </div>

            {currentTrack && <TrackStats track={currentTrack} />}

            <MapView
              track={currentTrack ? currentTrack.points : EMPTY_POINTS}
              trackName={currentTrack ? currentTrack.name : "Sortie libre"}
              resumeInitial={resumeInitial}
            />

            <div className="flex justify-center">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleReset}
                className="text-muted-foreground hover:text-accent-ink"
              >
                <ChevronLeft className="h-4 w-4" />
                {currentTrack ? "Importer une autre trace" : "Terminer la sortie"}
              </Button>
            </div>
          </div>
        </main>
      ) : (
        <main className="container mx-auto max-w-2xl px-4 pb-16 pt-6 sm:pt-8">
          {recoveryBanner}
          {restoring ? (
            <p className="text-center text-sm text-muted-foreground">
              Chargement de votre trace…
            </p>
          ) : (
            <div className="space-y-4 animate-rise-in">
              <TrackUploader onFileUpload={handleFileUpload} />

              <div className="flex items-center gap-3 text-muted-foreground">
                <div className="h-px flex-1 bg-border" />
                <span className="text-xs font-medium uppercase tracking-widest">
                  ou
                </span>
                <div className="h-px flex-1 bg-border" />
              </div>

              <Button
                variant="secondary"
                size="lg"
                className="h-16 w-full justify-between rounded-2xl px-4 text-base"
                onClick={() => setFreeRun(true)}
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent-ink">
                    <Play className="h-4 w-4 fill-current" />
                  </span>
                  Sortie libre (sans trace)
                </span>
                <ChevronRight className="h-5 w-5 text-muted-foreground" />
              </Button>
            </div>
          )}
        </main>
      )}
    </div>
  );
};

export default Index;
