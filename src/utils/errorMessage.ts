/** Message lisible d'une erreur quelconque, ou le texte de repli. */
export function errorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err) {
    const { message } = err;
    if (typeof message === "string" && message) return message;
  }
  return fallback;
}
