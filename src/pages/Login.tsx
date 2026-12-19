// src/pages/Login.tsx — connexion / inscription (email+mdp et Google).
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Browser } from "@capacitor/browser";
import { Loader2, Mountain } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { NATIVE_AUTH_REDIRECT } from "@/core/authRedirect";
import { useAuth } from "@/hooks/useAuth";
import { isNativeApp } from "@/lib/nativePlugin";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { errorMessage } from "@/utils/errorMessage";

const INPUT =
  "h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm shadow-sm transition-shadow placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-ring";

const GoogleMark = () => (
  <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden="true">
    <path
      fill="#FFC107"
      d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.2 6.1 29.4 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
    />
    <path
      fill="#FF3D00"
      d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.2 6.1 29.4 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
    />
    <path
      fill="#4CAF50"
      d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.6 39.6 16.3 44 24 44z"
    />
    <path
      fill="#1976D2"
      d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.3 4.3-4.1 5.6l6.2 5.2C41 35.5 44 30.1 44 24c0-1.3-.1-2.4-.4-3.5z"
    />
  </svg>
);

const Login = () => {
  const navigate = useNavigate();
  const { session } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  // Retour de Google (lien profond) : la session arrive et on revient à l'accueil.
  useEffect(() => {
    if (session) navigate("/");
  }, [session, navigate]);

  const handleEmail = async () => {
    if (!email || !password) {
      toast.error("Renseignez email et mot de passe.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        navigate("/");
      } else {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        toast.success("Compte créé ! Vérifiez vos emails si demandé.");
        navigate("/");
      }
    } catch (err) {
      toast.error(errorMessage(err, "Échec de l'authentification"));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    const native = isNativeApp();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: native ? NATIVE_AUTH_REDIRECT : `${window.location.origin}/`,
        skipBrowserRedirect: native,
      },
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    if (native && data.url) {
      // Ouvre le navigateur système ; le retour arrive par lien profond.
      await Browser.open({ url: data.url });
    }
  };

  return (
    <div className="relative min-h-[calc(100vh-3.5rem)] overflow-hidden bg-background px-4 py-10">
      <div className="pointer-events-none absolute -top-24 left-1/2 h-72 w-[36rem] max-w-full -translate-x-1/2 rounded-full bg-accent/15 blur-3xl" />
      <div className="relative mx-auto flex min-h-[70vh] max-w-sm items-center justify-center">
        <Card className="w-full p-6 shadow-lift animate-rise-in sm:p-7">
          <div className="mb-6 flex flex-col items-center text-center">
            <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand via-brand to-brand-soft text-accent shadow-soft ring-1 ring-inset ring-white/15">
              <Mountain className="h-7 w-7" />
            </span>
            <h1 className="text-2xl font-bold tracking-tight">Trail Navigator</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {mode === "signin"
                ? "Connexion à votre compte"
                : "Créer un compte"}
            </p>
          </div>

          <Segmented<"signin" | "signup">
            ariaLabel="Mode de connexion"
            value={mode}
            onChange={setMode}
            className="mb-5"
            options={[
              { value: "signin", label: "Connexion" },
              { value: "signup", label: "Inscription" },
            ]}
          />

          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void handleEmail();
            }}
          >
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                Email
              </span>
              <input
                type="email"
                placeholder="vous@exemple.fr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                className={INPUT}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                Mot de passe
              </span>
              <input
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={
                  mode === "signin" ? "current-password" : "new-password"
                }
                className={INPUT}
              />
            </label>
            <Button
              type="submit"
              size="lg"
              className="mt-1 w-full"
              disabled={busy}
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "signin" ? "Se connecter" : "S'inscrire"}
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3 text-muted-foreground">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs uppercase tracking-widest">ou</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <Button
            variant="outline"
            size="lg"
            className="w-full"
            onClick={() => void handleGoogle()}
          >
            <GoogleMark />
            Continuer avec Google
          </Button>

          <button
            type="button"
            className="mt-4 w-full text-center text-sm text-muted-foreground transition-colors hover:text-accent-ink"
            onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
          >
            {mode === "signin"
              ? "Pas de compte ? S'inscrire"
              : "Déjà un compte ? Se connecter"}
          </button>
        </Card>
      </div>
    </div>
  );
};

export default Login;
