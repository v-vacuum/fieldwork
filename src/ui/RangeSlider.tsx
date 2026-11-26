import { Slider } from "@base-ui/react/slider";
import { useState } from "react";
import { InputGroup, InputGroupInput, InputGroupText } from "../components/ui/input-group.tsx";

/** Null leaves that end open. */
export type NumberRange = { min: number | null; max: number | null };

/** How numbers read in the entry boxes. `scale` converts the stored value, so 0.85 can be typed as 85%. */
export type NumberUnit = { prefix?: string; suffix?: string; scale?: number };
export const MONEY_UNIT: NumberUnit = { prefix: "$" };
export const PERCENT_UNIT: NumberUnit = { suffix: "%", scale: 100 };

const numberFmt = new Intl.NumberFormat("en-CA", { maximumFractionDigits: 2 });
export const formatUnit = (value: number, { prefix = "", suffix = "", scale = 1 }: NumberUnit = {}) =>
  `${prefix}${numberFmt.format(value * scale)}${suffix}`;

/** "$100 – $500", "$100 or more", "$500 or less", or null when both ends are open. */
export function describeNumberRange({ min, max }: NumberRange, unit?: NumberUnit) {
  if (min != null && max != null) return `${formatUnit(min, unit)} – ${formatUnit(max, unit)}`;
  if (min != null) return `${formatUnit(min, unit)} or more`;
  if (max != null) return `${formatUnit(max, unit)} or less`;
  return null;
}

/** Bounds that cover the values, rounded out to whole steps. */
export function numberBounds(values: (number | null)[], step: number) {
  const known = values.filter((v) => v != null);
  const low = Math.floor(Math.min(0, ...known) / step) * step;
  const high = Math.ceil(Math.max(step, ...known) / step) * step;
  return { min: low, max: high };
}

/** Two thumbs plus typed ends. A thumb at the edge of the track means "no limit" on that side. */
export function RangeSlider({
  label,
  min,
  max,
  step = 1,
  value,
  onChange,
  unit,
}: {
  label: string;
  min: number;
  max: number;
  step?: number;
  value: NumberRange;
  onChange: (value: NumberRange) => void;
  unit?: NumberUnit;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const low = clamp(value.min ?? min);
  const high = Math.max(low, clamp(value.max ?? max));
  // Thumbs move freely and report once let go, so a drag is one change to the filter.
  const [moving, setMoving] = useState<readonly number[] | null>(null);
  const toRange = ([a, b]: readonly number[]): NumberRange => ({ min: a <= min ? null : a, max: b >= max ? null : b });
  const shown = moving ? toRange(moving) : value;
  return (
    <div className="range-slider" role="group" aria-label={label}>
      <Slider.Root
        className="data-horizontal:w-full"
        min={min}
        max={max}
        step={step}
        largeStep={step * 10}
        value={moving ?? [low, high]}
        onValueChange={(next) => setMoving(next)}
        onValueCommitted={(next) => {
          setMoving(null);
          onChange(toRange(next));
        }}
        thumbAlignment="edge"
      >
        <Slider.Control className="slider-control relative flex w-full touch-none items-center select-none">
          <Slider.Track className="slider-track relative grow overflow-hidden rounded-full bg-muted select-none">
            <Slider.Indicator className="slider-fill h-full bg-primary select-none" />
            <Slider.Thumb
              index={0}
              className="slider-thumb relative block size-3 shrink-0 rounded-full border border-ring bg-background ring-ring/50 transition-[color,box-shadow] select-none hover:ring-3 focus-visible:ring-3 focus-visible:outline-none"
              aria-label={`Minimum ${label.toLowerCase()}`}
              getAriaValueText={(_, v) => formatUnit(v, unit)}
            />
            <Slider.Thumb
              index={1}
              className="slider-thumb relative block size-3 shrink-0 rounded-full border border-ring bg-background ring-ring/50 transition-[color,box-shadow] select-none hover:ring-3 focus-visible:ring-3 focus-visible:outline-none"
              aria-label={`Maximum ${label.toLowerCase()}`}
              getAriaValueText={(_, v) => formatUnit(v, unit)}
            />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>
      <div className="range-inputs">
        <NumberEntry
          label={`Minimum ${label.toLowerCase()}`}
          placeholder={formatUnit(min, { scale: unit?.scale })}
          value={shown.min}
          unit={unit}
          onCommit={(next) => onChange({ min: next, max: next != null && value.max != null ? Math.max(next, value.max) : value.max })}
        />
        <span aria-hidden="true" className="muted">
          –
        </span>
        <NumberEntry
          label={`Maximum ${label.toLowerCase()}`}
          placeholder={formatUnit(max, { scale: unit?.scale })}
          value={shown.max}
          unit={unit}
          onCommit={(next) => onChange({ max: next, min: next != null && value.min != null ? Math.min(next, value.min) : value.min })}
        />
      </div>
    </div>
  );
}

function NumberEntry({
  label,
  placeholder,
  value,
  unit = {},
  onCommit,
}: {
  label: string;
  placeholder: string;
  value: number | null;
  unit?: NumberUnit;
  onCommit: (value: number | null) => void;
}) {
  const { prefix, suffix, scale = 1 } = unit;
  const [draft, setDraft] = useState<string | null>(null);
  const shown = value == null ? "" : String(Math.round(value * scale * 100) / 100);
  const commit = () => {
    if (draft === null) return;
    setDraft(null);
    const text = draft.replace(/[$,%\s]/g, "");
    const n = Number(text);
    if (text === "") onCommit(null);
    else if (Number.isFinite(n)) onCommit(n / scale);
  };
  return (
    <InputGroup className="control number-entry">
      {prefix && <InputGroupText aria-hidden="true">{prefix}</InputGroupText>}
      <InputGroupInput
        type="text"
        inputMode="decimal"
        aria-label={label}
        placeholder={placeholder}
        value={draft ?? shown}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
      />
      {suffix && <InputGroupText aria-hidden="true">{suffix}</InputGroupText>}
    </InputGroup>
  );
}
