/* Base styles load before any page, so a page's own stylesheet wins at equal specificity. */
import "./styles.css";
import "./ui/ui.css";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App.tsx";
import { queryClient } from "./api.ts";
import { TooltipProvider } from "./components/ui/tooltip.tsx";
import { applyTheme, savedTheme } from "./theme.ts";
import { ToastProvider } from "./ui/Toast.tsx";

applyTheme(savedTheme());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <TooltipProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </TooltipProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
