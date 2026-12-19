// Termine la connexion Google quand Android revient dans l'application.
import { Browser } from "@capacitor/browser";
import { parseAuthRedirect } from "@/core/authRedirect";
import { supabase } from "@/lib/supabase";

export type NativeAuthOutcome =
  | { handled: false }
  | { handled: true; error: string | null };

export async function handleNativeAuthUrl(
  url: string
): Promise<NativeAuthOutcome> {
  const parsed = parseAuthRedirect(url);
  if (!parsed) return { handled: false };

  try {
    await Browser.close(); // referme l'onglet de connexion ouvert par Google
  } catch {
    // Le navigateur n'était pas ouvert (lancement à froid par le lien).
  }

  if (parsed.kind === "error") {
    return { handled: true, error: parsed.message };
  }
  if (parsed.kind === "code") {
    const { error } = await supabase.auth.exchangeCodeForSession(parsed.code);
    return { handled: true, error: error?.message ?? null };
  }
  const { error } = await supabase.auth.setSession({
    access_token: parsed.accessToken,
    refresh_token: parsed.refreshToken,
  });
  return { handled: true, error: error?.message ?? null };
}
