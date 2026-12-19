// src/hooks/useAuth.tsx — état d'authentification global (session Supabase).
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { App } from "@capacitor/app";
import type { Session, User } from "@supabase/supabase-js";
import { toast } from "sonner";
import { handleNativeAuthUrl } from "@/lib/authDeepLink";
import { isNativeApp } from "@/lib/nativePlugin";
import { supabase } from "@/lib/supabase";

interface AuthState {
  session: Session | null;
  user: User | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({
  session: null,
  user: null,
  loading: true,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Session initiale
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    // Changements (connexion, déconnexion, retour OAuth)
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setLoading(false);
    });

    // Retour de connexion Google par lien profond (Android)
    let cancelled = false;
    let removeUrlListener: (() => void) | undefined;
    if (isNativeApp()) {
      const complete = async (url: string) => {
        const outcome = await handleNativeAuthUrl(url);
        if (cancelled || !outcome.handled) return;
        if (outcome.error) {
          toast.error(`Connexion impossible : ${outcome.error}`);
        }
      };
      App.addListener("appUrlOpen", ({ url }) => void complete(url)).then(
        (handle) => {
          if (cancelled) void handle.remove();
          else removeUrlListener = () => void handle.remove();
        }
      );
      App.getLaunchUrl()
        .then((launch) => {
          if (launch?.url) void complete(launch.url);
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
      removeUrlListener?.();
      sub.subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider
      value={{ session, user: session?.user ?? null, loading, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
