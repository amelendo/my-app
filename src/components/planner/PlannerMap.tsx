// Carte du planificateur : accrochage des points sur le réseau de sentiers,
// affichage des portions colorées par statut et chargement des sentiers.
import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { Layers, Loader2, LocateFixed } from "lucide-react";
import { toast } from "sonner";
import type { GeoBounds, LatLon } from "@/core/geoLines";
import type { PieceAssessment } from "@/core/routeQuality";
import type { SnapPoint } from "@/core/routeRouter";
import { isNetworkSpanTooLarge, type TrailWay } from "@/core/trailNetwork";
import { basemapCredits } from "@/core/basemaps";
import { Button } from "@/components/ui/button";
import {
  applyPlannerBasemap,
  setPlannerNetworkData,
  setPlannerRouteData,
  setPlannerWaypointsData,
  setupPlannerLayers,
} from "@/hooks/plannerMapLayers";
import type { OriginalVisibility } from "@/hooks/mapLayers";
import type { MapPrefs } from "@/lib/mapPrefs";

const MAP_STYLE = "mapbox://styles/mapbox/outdoors-v12";
const FRANCE: [number, number] = [2.35, 46.6];
const VIEW_KEY = "trail-navigator.plannerView.v1";

interface SavedView {
  lat: number;
  lon: number;
  zoom: number;
}

function loadView(): SavedView | null {
  try {
    const raw = localStorage.getItem(VIEW_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedView>;
    if (
      typeof parsed.lat === "number" &&
      typeof parsed.lon === "number" &&
      typeof parsed.zoom === "number" &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lon) &&
      Number.isFinite(parsed.zoom)
    ) {
      return { lat: parsed.lat, lon: parsed.lon, zoom: parsed.zoom };
    }
  } catch {
    // stockage illisible : vue par défaut
  }
  return null;
}

function saveView(map: mapboxgl.Map): void {
  try {
    const center = map.getCenter();
    localStorage.setItem(
      VIEW_KEY,
      JSON.stringify({ lat: center.lat, lon: center.lng, zoom: map.getZoom() })
    );
  } catch {
    // stockage indisponible : la vue n'est pas mémorisée
  }
}

export interface PlannerMapProps {
  prefs: MapPrefs;
  networkWays: TrailWay[];
  assessments: PieceAssessment[];
  waypoints: SnapPoint[];
  selectedIndex: number | null;
  networkLoading: boolean;
  networkError: string | null;
  focusPoints?: LatLon[];
  focusKey?: number;
  onMapPoint: (point: LatLon) => void;
  onLoadNetwork: (bounds: GeoBounds) => void;
}

export default function PlannerMap({
  prefs,
  networkWays,
  assessments,
  waypoints,
  selectedIndex,
  networkLoading,
  networkError,
  focusPoints,
  focusKey = 0,
  onMapPoint,
  onLoadNetwork,
}: PlannerMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const originals = useRef<OriginalVisibility>(new Map());
  const [ready, setReady] = useState(false);
  const onMapPointRef = useRef(onMapPoint);
  onMapPointRef.current = onMapPoint;
  const onLoadRef = useRef(onLoadNetwork);
  onLoadRef.current = onLoadNetwork;
  const initialFocus = useRef(focusPoints);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  useEffect(() => {
    if (!container.current) return;
    const originalsRef = originals.current;
    const view =
      initialFocus.current && initialFocus.current.length > 0 ? null : loadView();
    const first = initialFocus.current?.[0];
    mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN;
    const created = new mapboxgl.Map({
      container: container.current,
      style: MAP_STYLE,
      center: first
        ? [first.lon, first.lat]
        : view
        ? [view.lon, view.lat]
        : FRANCE,
      zoom: first ? 14 : view ? view.zoom : 5,
      attributionControl: false,
    });
    map.current = created;
    created.addControl(new mapboxgl.NavigationControl(), "top-right");
    created.on("click", (event) => {
      onMapPointRef.current({
        lat: event.lngLat.lat,
        lon: event.lngLat.lng,
      });
    });
    created.on("moveend", () => saveView(created));
    if (!first && !view && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          map.current?.flyTo({
            center: [position.coords.longitude, position.coords.latitude],
            zoom: 14,
            duration: 700,
          });
        },
        () => {}
      );
    }
    created.on("load", () => {
      setupPlannerLayers(created, prefsRef.current, originalsRef);
      setReady(true);
      const b = created.getBounds();
      if (!b) return;
      const bounds = {
        west: b.getWest(),
        east: b.getEast(),
        south: b.getSouth(),
        north: b.getNorth(),
      };
      if (!isNetworkSpanTooLarge(bounds)) onLoadRef.current(bounds);
    });

    return () => {
      created.remove();
      map.current = null;
      originalsRef.clear();
      setReady(false);
    };
  }, [container]);

  useEffect(() => {
    if (!ready || !map.current) return;
    applyPlannerBasemap(map.current, prefs, originals.current);
  }, [ready, prefs]);

  useEffect(() => {
    if (!ready || !map.current) return;
    setPlannerNetworkData(map.current, networkWays);
  }, [ready, networkWays]);

  useEffect(() => {
    if (!ready || !map.current) return;
    setPlannerRouteData(map.current, assessments, selectedIndex);
  }, [ready, assessments, selectedIndex]);

  useEffect(() => {
    if (!ready || !map.current) return;
    setPlannerWaypointsData(map.current, waypoints, selectedIndex);
  }, [ready, waypoints, selectedIndex]);

  useEffect(() => {
    if (!ready || !map.current || !focusPoints || focusPoints.length === 0) {
      return;
    }
    const bounds = new mapboxgl.LngLatBounds();
    focusPoints.forEach((p) => bounds.extend([p.lon, p.lat]));
    map.current.fitBounds(bounds, { padding: 50, maxZoom: 15, duration: 600 });
  }, [ready, focusKey, focusPoints]);

  const locate = () => {
    if (!navigator.geolocation) {
      toast.error("Position indisponible sur cet appareil.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        map.current?.flyTo({
          center: [position.coords.longitude, position.coords.latitude],
          zoom: 14,
          duration: 700,
        });
      },
      () => toast.error("Position indisponible. Vérifiez l'autorisation GPS."),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const loadCurrentView = () => {
    if (!map.current) return;
    const b = map.current.getBounds();
    if (!b) return;
    onLoadNetwork({
      west: b.getWest(),
      east: b.getEast(),
      south: b.getSouth(),
      north: b.getNorth(),
    });
  };

  const status = networkLoading
    ? "Chargement des sentiers…"
    : networkError
    ? networkError
    : networkWays.length > 0
    ? `${networkWays.length} sentier${networkWays.length > 1 ? "s" : ""} chargé${
        networkWays.length > 1 ? "s" : ""
      }`
    : "Déplacez la carte sur votre massif puis chargez les sentiers.";

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
      <div className="relative h-[420px] w-full sm:h-[480px]">
        <div ref={container} className="absolute inset-0" />
        <div className="absolute left-3 top-3 z-10 flex max-w-[calc(100%-4.25rem)] flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-9 bg-card/95 px-3 text-xs shadow-soft backdrop-blur"
            onClick={locate}
          >
            <LocateFixed className="h-4 w-4" />
            Ma position
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-9 bg-card/95 px-3 text-xs shadow-soft backdrop-blur"
            onClick={loadCurrentView}
            disabled={networkLoading}
          >
            {networkLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Layers className="h-4 w-4" />
            )}
            Charger les sentiers
          </Button>
        </div>

        <div className="pointer-events-none absolute bottom-3 left-3 right-16 z-10">
          <span
            className={`inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium shadow-sm backdrop-blur-sm ${
              networkError
                ? "border-destructive/40 bg-card/95 text-destructive"
                : "border-border/60 bg-card/90 text-muted-foreground"
            }`}
          >
            {networkLoading && <Loader2 className="h-3 w-3 animate-spin" />}
            <span className="truncate">{status}</span>
          </span>
        </div>
        <div className="pointer-events-none absolute bottom-3 right-3 z-10 max-w-[55%] text-right text-[9px] leading-tight">
          <span className="rounded border border-border/60 bg-card/85 px-1 py-0.5 text-muted-foreground">
            {basemapCredits(prefs.basemap, prefs.contours, false)} · OSM
          </span>
        </div>
      </div>
    </div>
  );
}
