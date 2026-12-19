import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { usePendingSync } from "@/hooks/usePendingSync";
import TopBar from "@/components/TopBar";
import ProtectedRoute from "@/components/ProtectedRoute";
import Index from "./pages/Index";
import Login from "./pages/Login";
import Runs from "./pages/Runs";
import RoutesPage from "./pages/Routes";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const PendingSync = () => {
  usePendingSync();
  return null;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster
        position="top-center"
        richColors
        closeButton
        toastOptions={{
          classNames: {
            toast:
              "rounded-2xl border border-border bg-card text-card-foreground shadow-lift",
            title: "text-sm font-semibold",
            description: "text-xs text-muted-foreground",
            actionButton: "rounded-lg bg-accent text-accent-foreground",
            cancelButton: "rounded-lg bg-muted text-muted-foreground",
          },
        }}
      />
      <BrowserRouter>
        <AuthProvider>
          <PendingSync />
          <TopBar />
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/routes" element={<RoutesPage />} />
            <Route path="/login" element={<Login />} />
            <Route
              path="/runs"
              element={
                <ProtectedRoute>
                  <Runs />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
