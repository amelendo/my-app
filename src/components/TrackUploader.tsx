import { FileUp, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface TrackUploaderProps {
  onFileUpload: (file: File) => void;
}

const TrackUploader = ({ onFileUpload }: TrackUploaderProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file && file.name.toLowerCase().endsWith(".gpx")) {
      onFileUpload(file);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileUpload(file);
    }
  };

  const openPicker = () => fileInputRef.current?.click();

  return (
    <Card
      className={cn(
        "group cursor-pointer border-2 border-dashed bg-card/80 backdrop-blur-sm transition-all duration-300",
        dragging
          ? "scale-[1.01] border-accent bg-accent/10 shadow-lift"
          : "border-border hover:border-accent/60 hover:shadow-lift"
      )}
      onDrop={handleDrop}
      onDragEnter={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => setDragging(false)}
      onClick={openPicker}
    >
      <div className="flex flex-col items-center justify-center gap-4 px-6 py-10 text-center sm:py-12">
        <span
          className={cn(
            "flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-accent to-amber-300 text-accent-foreground shadow-soft transition-transform duration-300 group-hover:-translate-y-0.5",
            dragging && "-translate-y-1 scale-105"
          )}
        >
          <Upload className="h-7 w-7" />
        </span>
        <div className="space-y-1.5">
          <h3 className="text-lg font-semibold tracking-tight sm:text-xl">
            Importer une trace GPX
          </h3>
          <p className="mx-auto max-w-sm text-sm text-muted-foreground">
            Déposez votre fichier .gpx ici ou touchez pour le choisir sur votre
            téléphone.
          </p>
        </div>
        <Button
          variant="default"
          className="mt-1"
          onClick={(e) => {
            e.stopPropagation();
            openPicker();
          }}
        >
          <FileUp className="h-4 w-4" />
          Choisir un fichier GPX
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".gpx"
          onChange={handleFileSelect}
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
        />
      </div>
    </Card>
  );
};

export default TrackUploader;
