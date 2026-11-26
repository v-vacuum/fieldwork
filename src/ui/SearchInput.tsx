import { useEffect, useRef } from "react";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "../components/ui/input-group.tsx";
import { cx } from "./cx.ts";
import { CloseIcon, SearchIcon } from "./icons.tsx";

const SHORTCUT = "/";
const TYPING = "input, textarea, select, [contenteditable='true'], [role='textbox']";

/** Text search. "/" focuses it from anywhere on the page; Escape clears it. */
export function SearchInput({
  value,
  onChange,
  label = "Search",
  placeholder = label,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== SHORTCUT || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest(TYPING)) return;
      const el = input.current;
      // Behind an open modal the field can't take focus, so the key stays with the modal.
      if (!el || (document.querySelector("dialog[open]") && !el.closest("dialog[open]"))) return;
      e.preventDefault();
      el.focus();
      el.select();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <InputGroup className={cx("search-input", className)}>
      <InputGroupAddon className="search-input-icon" aria-hidden="true">
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        ref={input}
        type="text"
        role="searchbox"
        className="search-input-control"
        aria-label={label}
        aria-keyshortcuts={SHORTCUT}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || !value) return;
          e.preventDefault();
          onChange("");
        }}
      />
      {value ? (
        <InputGroupButton
          size="icon-sm"
          className="search-input-clear"
          aria-label="Clear search"
          onClick={() => {
            onChange("");
            input.current?.focus();
          }}
        >
          <CloseIcon aria-hidden="true" />
        </InputGroupButton>
      ) : (
        <InputGroupAddon className="search-input-shortcut" align="inline-end">
          <kbd className="control-kbd" aria-hidden="true">
            {SHORTCUT}
          </kbd>
        </InputGroupAddon>
      )}
    </InputGroup>
  );
}
