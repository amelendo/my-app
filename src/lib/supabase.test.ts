import { expect, it, vi } from "vitest";

// LOT 1-D
it("l'application se charge sans configuration Supabase", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "");
  vi.resetModules();
  const mod = await import("@/lib/supabase");
  expect(mod.isSupabaseConfigured).toBe(false);
  vi.unstubAllEnvs();
});
