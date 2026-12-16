// Export du dernier parcours enregistré. L'API Strava étant payante, on
// télécharge le GPX et on ouvre la page d'import Strava.
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { exportToGpx } from "@/utils/exportGpx";
import type { TrackPoint } from "@/utils/gpxParser";

interface ExportButtonsProps {
  points: TrackPoint[];
  trackName: string;
}

const ExportButtons = ({ points, trackName }: ExportButtonsProps) => {
  const exportGpx = () => exportToGpx(points, `${trackName}_run`);

  const exportForStrava = () => {
    exportGpx();
    toast.info("GPX téléchargé — déposez-le sur la page Strava qui s'ouvre.");
    window.open("https://www.strava.com/upload/select", "_blank", "noopener");
  };

  return (
    <div className="space-y-2">
      <Button
        size="sm"
        variant="secondary"
        className="w-full"
        onClick={exportGpx}
      >
        Export GPX
      </Button>
      <Button
        size="sm"
        className="w-full bg-[#fc4c02] hover:bg-[#e34402] text-white"
        onClick={exportForStrava}
      >
        <Upload className="h-4 w-4 mr-2" />
        Exporter pour Strava
      </Button>
    </div>
  );
};

export default ExportButtons;
