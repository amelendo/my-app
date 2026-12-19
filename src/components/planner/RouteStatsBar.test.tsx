import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import RouteStatsBar from "@/components/planner/RouteStatsBar";
import type { RouteStats } from "@/core/routeStats";

function stats(overrides: Partial<RouteStats> = {}): RouteStats {
  return {
    distanceM: 0,
    gainM: null,
    lossM: null,
    minEleM: null,
    maxEleM: null,
    knownCount: 0,
    sampleCount: 0,
    ...overrides,
  };
}

it("affiche la distance et le dénivelé connus", () => {
  render(
    <RouteStatsBar
      stats={stats({
        distanceM: 1230,
        gainM: 245,
        lossM: 120,
        minEleM: 820,
        maxEleM: 965,
        knownCount: 12,
        sampleCount: 12,
      })}
      status="ready"
    />
  );
  expect(screen.getByText("1,2 km")).toBeTruthy();
  expect(screen.getByText("245 m")).toBeTruthy();
  expect(screen.getByText("120 m")).toBeTruthy();
  expect(screen.getByText("820 m – 965 m")).toBeTruthy();
});

it("garde la distance pendant le calcul du dénivelé", () => {
  render(<RouteStatsBar stats={stats({ distanceM: 640 })} status="loading" />);
  expect(screen.getByText("0,6 km")).toBeTruthy();
  expect(screen.getAllByText("Calcul…")).toHaveLength(3);
});

it("signale un dénivelé indisponible sans masquer la distance", () => {
  render(<RouteStatsBar stats={stats({ distanceM: 1010 })} status="error" />);
  expect(screen.getByText("1,0 km")).toBeTruthy();
  expect(screen.getAllByText("Indisponible")).toHaveLength(3);
});
