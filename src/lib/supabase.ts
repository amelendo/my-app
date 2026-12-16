// src/lib/supabase.ts — client Supabase (auth + base de données).
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!url || !anonKey) {
  // Message explicite plutôt qu'une erreur cryptique au premier appel
  console.warn(
    "Supabase non configuré : définissez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY."
  );
}

/** Faux : l'appli fonctionne sans compte, la connexion est masquée. */
export const isSupabaseConfigured = Boolean(url && anonKey);

// createClient lève une erreur si l'URL est vide, ce qui donnerait un écran
// blanc. Les valeurs de repli ne servent qu'à construire le client.
export const supabase = createClient(
  url || "http://localhost:54321",
  anonKey || "non-configure"
);
