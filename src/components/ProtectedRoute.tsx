// src/components/ProtectedRoute.tsx — redirige vers /login si non connecté.
import { Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";

export default function ProtectedRoute({
  children,
}: {
  children: JSX.Element;
}) {
  const { session, loading } = useAuth();

  if (loading) {
    return (
      <div
        role="status"
        className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-muted-foreground"
      >
        <Loader2 className="h-6 w-6 animate-spin text-accent-ink" />
        <p className="text-sm">Chargement…</p>
      </div>
    );
  }
  if (!isSupabaseConfigured) return <Navigate to="/" replace />;
  if (!session) return <Navigate to="/login" replace />;
  return children;
}
