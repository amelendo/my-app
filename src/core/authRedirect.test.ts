import { describe, expect, it } from "vitest";
import { NATIVE_AUTH_REDIRECT, parseAuthRedirect } from "@/core/authRedirect";

describe("parseAuthRedirect", () => {
  it("pointe vers le lien profond de l'application", () => {
    expect(NATIVE_AUTH_REDIRECT).toBe(
      "com.amelendo.trailnavigator://auth-callback"
    );
  });

  it("extrait les jetons d'un retour implicite Supabase", () => {
    const url =
      "com.amelendo.trailnavigator://auth-callback#access_token=abc.def&refresh_token=xyz&expires_in=3600&token_type=bearer";
    expect(parseAuthRedirect(url)).toEqual({
      kind: "tokens",
      accessToken: "abc.def",
      refreshToken: "xyz",
    });
  });

  it("extrait le code d'un retour PKCE", () => {
    const url = "com.amelendo.trailnavigator://auth-callback?code=code-123";
    expect(parseAuthRedirect(url)).toEqual({ kind: "code", code: "code-123" });
  });

  it("lit aussi les paramètres placés dans le fragment", () => {
    const url =
      "com.amelendo.trailnavigator://auth-callback?error=access_denied&error_description=Annul%C3%A9";
    expect(parseAuthRedirect(url)).toEqual({ kind: "error", message: "Annulé" });
  });

  it("ignore les liens d'une autre origine", () => {
    expect(
      parseAuthRedirect("https://exemple.fr/auth-callback#access_token=a&refresh_token=b")
    ).toBeNull();
    expect(parseAuthRedirect("com.amelendo.trailnavigator://autre")).toBeNull();
    expect(parseAuthRedirect("pas une url")).toBeNull();
  });

  it("signale une réponse incomplète", () => {
    expect(
      parseAuthRedirect("com.amelendo.trailnavigator://auth-callback")
    ).toEqual(
      expect.objectContaining({ kind: "error" })
    );
  });
});
