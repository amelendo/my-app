// Lecture du lien profond par lequel Supabase renvoie la connexion Google
// dans l'application Android.
export const NATIVE_AUTH_SCHEME = "com.amelendo.trailnavigator";
export const NATIVE_AUTH_REDIRECT = `${NATIVE_AUTH_SCHEME}://auth-callback`;

export type AuthRedirectResult =
  | { kind: "tokens"; accessToken: string; refreshToken: string }
  | { kind: "code"; code: string }
  | { kind: "error"; message: string };

export function parseAuthRedirect(url: string): AuthRedirectResult | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== `${NATIVE_AUTH_SCHEME}:`) return null;
  if (parsed.hostname !== "auth-callback") return null;

  const hash = new URLSearchParams(parsed.hash.replace(/^#/, ""));
  const query = parsed.searchParams;

  const error =
    hash.get("error_description") ??
    query.get("error_description") ??
    hash.get("error") ??
    query.get("error");
  if (error) return { kind: "error", message: error };

  const accessToken = hash.get("access_token") ?? query.get("access_token");
  const refreshToken =
    hash.get("refresh_token") ?? query.get("refresh_token");
  if (accessToken && refreshToken) {
    return { kind: "tokens", accessToken, refreshToken };
  }

  const code = query.get("code");
  if (code) return { kind: "code", code };

  return { kind: "error", message: "Réponse de connexion incomplète." };
}
