import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import type { ReactNode } from "react";

/** An option shows its label, or only its icon with the label as its accessible name. */
export type Segment<V extends string> = { value: V; label: string; icon?: ReactNode };

/** One choice from two to four, all visible at once. */
export function SegmentedControl<V extends string>({
  label,
  segments,
  value,
  onChange,
}: {
  label: string;
  segments: readonly Segment<V>[];
  value: V;
  onChange: (value: V) => void;
}) {
  return (
    <ToggleGroup
      className="segmented"
      aria-label={label}
      value={[value]}
      onValueChange={(next) => {
        if (next.length > 0) onChange(next[0]);
      }}
    >
      {segments.map((s) => (
        <Toggle key={s.value} value={s.value} className="segment" aria-label={s.icon ? s.label : undefined} title={s.icon ? s.label : undefined}>
          {s.icon ?? s.label}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}
