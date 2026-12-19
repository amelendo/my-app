import { describe, expect, it } from "vitest";
import {
  clearReview,
  normalizeReviews,
  setReviewFlag,
} from "@/core/routeDraft";

describe("routeDraft", () => {
  it("aligne les signalements sur le nombre de portions", () => {
    const out = normalizeReviews([{ scout: true }], 3);
    expect(out).toHaveLength(3);
    expect(out[0].scout).toBe(true);
    expect(out[1]).toEqual({});
    expect(out[2]).toEqual({});
    expect(normalizeReviews([{ scout: true }, { uncertain: true }], 1)).toEqual([
      { scout: true },
    ]);
  });

  it("ajoute, retire et efface un signalement", () => {
    let reviews = setReviewFlag([], 1, "forbidden", true);
    expect(reviews[0]).toEqual({});
    expect(reviews[1]).toEqual({ forbidden: true });

    reviews = setReviewFlag(reviews, 1, "acknowledged", true);
    expect(reviews[1]).toEqual({ forbidden: true, acknowledged: true });

    reviews = setReviewFlag(reviews, 1, "forbidden", false);
    expect(reviews[1]).toEqual({ acknowledged: true });

    reviews = clearReview(reviews, 1);
    expect(reviews[1]).toEqual({});
  });
});
