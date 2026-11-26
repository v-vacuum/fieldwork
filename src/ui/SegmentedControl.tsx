import type { ReactNode } from "react";
import { ToggleGroup, ToggleGroupItem } from "../components/ui/toggle-group.tsx";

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
      className="segmented rounded-lg border bg-muted/40 p-0.5"
      variant="default"
      size="sm"
      spacing={0}
      aria-label={label}
      value={[value]}
      onValueChange={(next) => {
        const selected = segments.find((segment) => segment.value === next[0])?.value;
        if (selected !== undefined) onChange(selected);
      }}
    >
      {segments.map((segment) => (
        <ToggleGroupItem
          key={segment.value}
          value={segment.value}
          className="segment border-0 px-2.5 data-pressed:bg-background data-pressed:shadow-sm"
          aria-label={segment.icon ? segment.label : undefined}
          title={segment.icon ? segment.label : undefined}
        >
          {segment.icon ?? segment.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
