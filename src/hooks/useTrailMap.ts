// La carte Mapbox : création, fonds et calques, trace de référence, parcours,
// repère de position et point de repli. Créée une seule fois ; un changement
// de trace ou de préférence met à jour ses données.
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import type { FallbackTarget } from "@/core/fallback";
import type { HikingLine } from "@/core/hikingRoutes";
import type { MapPrefs } from "@/lib/mapPrefs";
import type { TrackPoint } from "@/utils/gpxParser";
import type { Bounds } from "@/utils/prefetchTiles";
import {
  applyBasemap,
  setHikingData,
  setHikingVisible,
  setupTerrainLayers,
  type OriginalVisibility,
} from "@/hooks/mapLayers";

export const MAP_STYLE = "mapbox://styles/mapbox/outdoors-v12";
const FRANCE: [number, number] = [2.35, 46.6];

interface LatLon {
  lat: number;
  lon: number;
}

export interface TrailMapOptions {
  prefs: MapPrefs;
  hikingLines: HikingLine[];
}

const line = (points: LatLon[]): GeoJSON.Feature => ({
  type: "Feature",
  properties: {},
  geometry: {
    type: "LineString",
    coordinates: points.map((p) => [p.lon, p.lat]),
  },
});

function createMarker(): mapboxgl.Marker {
  const el = document.createElement("div");
  el.setAttribute("aria-label", "Votre position");
  el.style.cssText =
    "width:20px;height:20px;border-radius:50%;border:3px solid white;box-shadow:0 0 10px rgba(47,128,237,0.7)";
  return new mapboxgl.Marker(el);
}

function createFallbackMarker(): mapboxgl.Marker {
  const el = document.createElement("div");
  el.setAttribute("aria-label", "Point de repli");
  el.textContent = "✚";
  el.style.cssText =
    "width:26px;height:26px;border-radius:50%;background:#f97316;border:3px solid white;" +
    "box-shadow:0 0 12px rgba(249,115,22,0.9);display:flex;align-items:center;" +
    "justify-content:center;color:white;font-weight:700;font-size:14px;line-height:1";
  return new mapboxgl.Marker(el);
}

export function useTrailMap(
  container: RefObject<HTMLDivElement>,
  panel: RefObject<HTMLDivElement>, // panneau posé sur la carte, s'il y en a un
  track: TrackPoint[],
  onUserMove: () => void,
  options: TrailMapOptions
) {
  const map = useRef<mapboxgl.Map | null>(null);
  const marker = useRef<mapboxgl.Marker | null>(null);
  const fallbackMarker = useRef<mapboxgl.Marker | null>(null);
  const originals = useRef<OriginalVisibility>(new Map());
  const [ready, setReady] = useState(false);
  const initialTrack = useRef(track);
  const centeredTrack = useRef(track);
  const onUserMoveRef = useRef(onUserMove);
  onUserMoveRef.current = onUserMove;
  const prefsRef = useRef(options.prefs);
  prefsRef.current = options.prefs;
  const hikingRef = useRef(options.hikingLines);
  hikingRef.current = options.hikingLines;

  useEffect(() => {
    if (!container.current) return;
    const originalsRef = originals.current;
    const first = initialTrack.current[0];
    mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN;
    const created = new mapboxgl.Map({
      container: container.current,
      style: MAP_STYLE,
      center: first ? [first.lon, first.lat] : FRANCE,
      zoom: first ? 13 : 5,
      attributionControl: false, // mentions gérées par l'interface
    });
    map.current = created;
    created.addControl(new mapboxgl.NavigationControl(), "top-right");
    created.on("dragstart", () => onUserMoveRef.current());
    created.on("load", () => {
      const prefs = prefsRef.current;
      setupTerrainLayers(created, prefs.basemap, prefs.contours, originalsRef);
      setHikingData(created, hikingRef.current);
      setHikingVisible(created, prefs.hiking);
      created.addSource("route", { type: "geojson", data: line([]) });
      created.addLayer({
        id: "route",
        type: "line",
        source: "route",
        paint: { "line-color": "#ff5a1f", "line-width": 4 },
      });
      created.addSource("userPath", { type: "geojson", data: line([]) });
      created.addLayer({
        id: "userPathLine",
        type: "line",
        source: "userPath",
        paint: {
          "line-color": "#2f80ed",
          "line-width": 3,
          "line-dasharray": [2, 2],
        },
      });
      setReady(true);
    });

    return () => {
      created.remove();
      map.current = null;
      marker.current = null; // il appartenait à la carte supprimée
      fallbackMarker.current = null;
      originalsRef.clear();
      setReady(false);
    };
  }, [container]);

  // Fond de carte et courbes de niveau
  useEffect(() => {
    if (!ready || !map.current) return;
    applyBasemap(
      map.current,
      options.prefs.basemap,
      options.prefs.contours,
      originals.current
    );
  }, [ready, options.prefs.basemap, options.prefs.contours]);

  // Tracés GR/PR
  useEffect(() => {
    if (!ready || !map.current) return;
    setHikingData(map.current, options.hikingLines);
    setHikingVisible(map.current, options.prefs.hiking);
  }, [ready, options.hikingLines, options.prefs.hiking]);

  const setLine = useCallback((id: "route" | "userPath", points: LatLon[]) => {
    const source = map.current?.getSource(id) as
      | mapboxgl.GeoJSONSource
      | undefined;
    source?.setData(line(points));
  }, []);

  // Trace de référence : dessin, et recentrage si elle vient de changer
  useEffect(() => {
    if (ready) setLine("route", track);
    if (centeredTrack.current !== track) {
      centeredTrack.current = track;
      if (track.length > 0) {
        map.current?.jumpTo({ center: [track[0].lon, track[0].lat], zoom: 13 });
      }
    }
  }, [ready, track, setLine]);

  const drawPath = useCallback(
    (points: LatLon[]) => setLine("userPath", points),
    [setLine]
  );

  /** Place le repère : bleu si la position est précise, gris sinon. */
  const showPosition = useCallback((p: LatLon, precise: boolean) => {
    if (!map.current) return;
    if (marker.current) {
      marker.current.setLngLat([p.lon, p.lat]);
    } else {
      marker.current = createMarker().setLngLat([p.lon, p.lat]);
      marker.current.addTo(map.current);
    }
    marker.current.getElement().style.background = precise
      ? "#2f80ed"
      : "#64748b";
  }, []);

  /** Affiche ou retire le repère du point de repli. */
  const setFallbackMarker = useCallback((target: FallbackTarget | null) => {
    if (!map.current) return;
    if (!target) {
      fallbackMarker.current?.remove();
      fallbackMarker.current = null;
      return;
    }
    if (!fallbackMarker.current) {
      fallbackMarker.current = createFallbackMarker();
    }
    fallbackMarker.current
      .setLngLat([target.lon, target.lat])
      .addTo(map.current);
  }, []);

  const follow = useCallback((p: LatLon) => {
    map.current?.easeTo({
      center: [p.lon, p.lat],
      zoom: Math.max(map.current.getZoom(), 14),
      duration: 500,
    });
  }, []);

  /** Cadre la carte sur des points, hors de la zone cachée par le panneau. */
  const frame = useCallback(
    (points: LatLon[]) => {
      const el = container.current;
      if (!map.current || !el || points.length === 0) return;
      const bounds = new mapboxgl.LngLatBounds();
      points.forEach((p) => bounds.extend([p.lon, p.lat]));

      const padding = { top: 40, bottom: 40, left: 40, right: 40 };
      if (!panel.current) {
        padding.top = 100; // écran de course : boutons en haut et en bas
        padding.bottom = 170;
      } else if (el.clientWidth < 640) {
        // Téléphone : le panneau est au-dessus. Grand écran : il est à gauche.
        padding.top = Math.min(
          panel.current.offsetHeight + 40,
          el.clientHeight - 160
        );
      } else {
        padding.left = panel.current.offsetWidth + 50;
      }
      map.current.fitBounds(bounds, { padding, maxZoom: 15, duration: 800 });
    },
    [container, panel]
  );

  const resize = useCallback(() => map.current?.resize(), []);

  const getBounds = useCallback((): Bounds | null => {
    const b = map.current?.getBounds();
    if (!b) return null;
    return {
      west: b.getWest(),
      east: b.getEast(),
      south: b.getSouth(),
      north: b.getNorth(),
    };
  }, []);

  return {
    ready,
    drawPath,
    showPosition,
    setFallbackMarker,
    follow,
    frame,
    resize,
    getBounds,
  };
}
