import { useState } from "react";
import { useDirty } from "./panelContext.ts";

const MAX_NUMBER = 1e9;

/** What's wrong with a typed number, or null when it's fine. Negative numbers are never allowed. */
export function numberProblem(text: string, { required = false, whole = false } = {}): string | null {
  if (text.trim() === "") return required ? "Enter a number." : null;
  const n = Number(text);
  if (!Number.isFinite(n)) return "Enter a number.";
  if (n < 0) return "Enter zero or more.";
  if (n > MAX_NUMBER) return "Enter a smaller number.";
  if (whole && !Number.isInteger(n)) return "Enter a whole number.";
  return null;
}

/** Moves focus to the first field marked invalid, once the marks have rendered. */
export function focusFirstInvalid(form: HTMLElement) {
  requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}

/**
 * Form values compared against what was last saved. Seeded once: later refetches don't replace
 * what someone is typing, and only fields they changed differ from the seed.
 */
export function useDraft<T extends Record<string, string>>(initial: T) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const keys = Object.keys(draft) as (keyof T)[];
  const changed = keys.filter((k) => draft[k] !== saved[k]);
  useDirty(changed.length > 0);
  return {
    draft,
    saved,
    changed,
    set: (patch: Partial<T>) => setDraft((d) => ({ ...d, ...patch })),
    /** Pass the values that were submitted; anything typed since stays unsaved. */
    markSaved: setSaved,
    revert: () => setDraft(saved),
  };
}
