// Données GeoJSON du planificateur : réseau de sentiers, portions du parcours
// classées par statut, portion sélectionnée et points d'accrochage.
import type { LatLon } from "@/core/geoLines";
import type { PieceAssessment } from "@/core/routeQuality";
import type { SnapPoint } from "@/core/routeRouter";
import type { TrailWay } from "@/core/trailNetwork";

export type PlannerFeedbackKind = "pending" | "error" | "confirm";

export interface PlannerFeedback {
  point: LatLon;
  kind: PlannerFeedbackKind;
  message: string;
}

const EMPTY: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

function lineFeature(
  points: Array<{ lat: number; lon: number }>,
  properties: Record<string, string | number | boolean>
): GeoJSON.Feature {
  return {
    type: "Feature",
    properties,
    geometry: {
      type: "LineString",
      coordinates: points.map((p) => [p.lon, p.lat]),
    },
  };
}

export function trailNetworkGeoJson(ways: TrailWay[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: ways.map((way) =>
      lineFeature(way.points, {
        id: way.id,
        kind: way.kind,
        access: way.access,
        lowTraffic: way.lowTraffic,
        name: way.name ?? "",
      })
    ),
  };
}

export function routeGeoJson(
  assessments: PieceAssessment[]
): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: assessments.map((item) =>
      lineFeature(item.piece.points, {
        index: item.index,
        category: item.category,
        kind: item.piece.kind,
        access: item.piece.access,
        lowTraffic: item.piece.lowTraffic,
        name: item.piece.name ?? "",
      })
    ),
  };
}

export function selectedPieceGeoJson(
  assessment: PieceAssessment | undefined
): GeoJSON.FeatureCollection {
  if (!assessment) return EMPTY;
  return {
    type: "FeatureCollection",
    features: [
      lineFeature(assessment.piece.points, { index: assessment.index }),
    ],
  };
}

/** Point cliqué en attente, refusé ou à confirmer, pour un retour visuel. */
export function feedbackGeoJson(
  feedback: Pick<PlannerFeedback, "point" | "kind"> | null
): GeoJSON.FeatureCollection {
  if (!feedback) return EMPTY;
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { kind: feedback.kind },
        geometry: {
          type: "Point",
          coordinates: [feedback.point.lon, feedback.point.lat],
        },
      },
    ],
  };
}

export function waypointsGeoJson(
  waypoints: SnapPoint[],
  selectedIndex?: number | null
): GeoJSON.FeatureCollection {
  const hasSelection = selectedIndex !== undefined && selectedIndex !== null;
  return {
    type: "FeatureCollection",
    features: waypoints.map((w, index) => ({
      type: "Feature",
      properties: hasSelection
        ? { index, selected: index === selectedIndex }
        : { index },
      geometry: {
        type: "Point",
        coordinates: [w.point.lon, w.point.lat],
      },
    })),
  };
}
