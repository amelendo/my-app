// src/components/TopBar.tsx — barre supérieure : identité, thème, liens et compte.
import { Link, useNavigate } from "react-router-dom";
import { LogIn, LogOut, Mountain, Route, Waypoints } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { isSupabaseConfigured } from "@/lib/supabase";

export default function TopBar() {
  const { session, user, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate("/login");
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/70 bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="container mx-auto flex h-14 items-center justify-between gap-2 px-3 sm:px-4">
        <Link
          to="/"
          aria-label="Trail Navigator — accueil"
          className="flex min-w-0 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand via-brand to-brand-soft text-accent shadow-soft ring-1 ring-inset ring-white/15">
            <Mountain className="h-5 w-5" />
          </span>
          <span className="hidden truncate text-[15px] font-bold tracking-tight sm:inline">
            Trail Navigator
          </span>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-1.5" aria-label="Navigation">
          <ThemeToggle />
          <Link
            to="/routes"
            aria-label="Créer un parcours"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Waypoints className="h-4 w-4" />
            <span className="hidden sm:inline">Parcours</span>
          </Link>
          {session ? (
            <>
              <Link
                to="/runs"
                aria-label="Mes sorties"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Route className="h-4 w-4" />
                <span className="hidden sm:inline">Mes sorties</span>
              </Link>
              <span className="hidden max-w-[12rem] truncate text-xs text-muted-foreground lg:inline">
                {user?.email}
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="h-9 px-2.5"
                onClick={handleSignOut}
                aria-label="Déconnexion"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Déconnexion</span>
              </Button>
            </>
          ) : (
            isSupabaseConfigured && (
              <Link
                to="/login"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LogIn className="h-4 w-4" />
                Se connecter
              </Link>
            )
          )}
        </nav>
      </div>
    </header>
  );
}
