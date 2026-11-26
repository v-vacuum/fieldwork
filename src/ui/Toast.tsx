import { createContext, type ReactNode, use, useCallback } from "react";
import { toast } from "sonner";
import { Toaster } from "../components/ui/sonner.tsx";

const TOAST_MS = 5000;

const ToastContext = createContext<(message: string) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const show = useCallback((message: string) => {
    toast(message, { duration: TOAST_MS });
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      <Toaster position="bottom-right" />
    </ToastContext>
  );
}

export const useToast = () => use(ToastContext);
