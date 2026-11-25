import { createContext, use, useId, useLayoutEffect } from "react";

type PanelActions = {
  setDirty: (form: string, dirty: boolean) => void;
  /** Runs `go`, first asking about unsaved changes when there are any. */
  leave: (go: () => void) => void;
  askToCancel: () => void;
  addContactEmail: () => void;
};

const PanelContext = createContext<PanelActions>({
  setDirty: () => {},
  leave: (go) => go(),
  askToCancel: () => {},
  addContactEmail: () => {},
});

export const PanelProvider = PanelContext;
export const usePanel = () => use(PanelContext);

/** Registers a form's unsaved changes, so the panel asks before losing them. */
export function useDirty(dirty: boolean) {
  const form = useId();
  const { setDirty } = usePanel();
  useLayoutEffect(() => {
    setDirty(form, dirty);
    return () => setDirty(form, false);
  }, [form, dirty, setDirty]);
}
