// Export du dernier parcours enregistré. L'API Strava étant payante, on
// exporte le GPX (téléchargement sur le web, feuille de partage sur Android)
// et on ouvre la page d'import Strava.
import { Browser } from "@capacitor/browser";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { isNativeApp } from "@/lib/nativePlugin";
import { errorMessage } from "@/utils/errorMessage";
import { exportToGpx } from "@/utils/exportGpx";
import type { TrackPoint } from "@/utils/gpxParser";

const STRAVA_UPLOAD_URL = "https://www.strava.com/upload/select";

interface ExportButtonsProps {
  points: TrackPoint[];
  trackName: string;
}

const ExportButtons = ({ points, trackName }: ExportButtonsProps) => {
  const exportGpx = async (): Promise<boolean> => {
    try {
      await exportToGpx(points, `${trackName}_run`);
      return true;
    } catch (err) {
      toast.error(errorMessage(err, "Export GPX impossible"));
      return false;
    }
  };

  const exportForStrava = async () => {
    const ok = await exportGpx();
    if (!ok) return;
    if (isNativeApp()) {
      await Browser.open({ url: STRAVA_UPLOAD_URL });
      return;
    }
    toast.info("GPX téléchargé — déposez-le sur la page Strava qui s'ouvre.");
    window.open(STRAVA_UPLOAD_URL, "_blank", "noopener");
  };

  return (
    <div className="space-y-2 rounded-xl border border-border/70 bg-muted/30 p-2.5">
      <p className="text-xs font-semibold">Export</p>
      <Button
        size="sm"
        variant="outline"
        className="w-full justify-start"
        onClick={() => void exportGpx()}
      >
        <Download className="h-4 w-4 text-accent-ink" />
        Export GPX
      </Button>
      <Button
        size="sm"
        className="w-full justify-start bg-[#fc4c02] text-white hover:bg-[#e34402]"
        onClick={() => void exportForStrava()}
      >
        <Upload className="h-4 w-4" />
        Exporter pour Strava
      </Button>
    </div>
  );
};

export default ExportButtons;
