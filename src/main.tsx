import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LucideProvider } from "lucide-react";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { AppNavigationProvider } from "./lib/app-navigation";
import { applyRememberedPaint } from "./lib/settings";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 30_000,
    },
  },
});

// Before the first paint: the persisted copy only arrives later, over IPC.
applyRememberedPaint();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <LucideProvider strokeWidth={1.75}>
          <AppNavigationProvider><App /></AppNavigationProvider>
        </LucideProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
