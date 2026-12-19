import { useLocation, Link } from "react-router-dom";
import { useEffect } from "react";
import { Compass, Home } from "lucide-react";
import { Button } from "@/components/ui/button";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <main className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center bg-background px-4 py-16">
      <div className="w-full max-w-sm text-center animate-rise-in">
        <span className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-accent/15 text-accent-ink">
          <Compass className="h-8 w-8" />
        </span>
        <p className="text-6xl font-extrabold tracking-tight text-primary">404</p>
        <h1 className="mt-3 text-xl font-semibold">Cette page n'existe pas.</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Le sentier que vous cherchez a dû être balisé ailleurs.
        </p>
        <Button asChild className="mt-6">
          <Link to="/">
            <Home className="h-4 w-4" />
            Retour à l'accueil
          </Link>
        </Button>
      </div>
    </main>
  );
};

export default NotFound;
