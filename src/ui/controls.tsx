import { type ComponentProps, type ReactNode, useId, useState } from "react";
import { Link, type LinkProps } from "react-router";
import { Alert, AlertDescription } from "../components/ui/alert.tsx";
import { Button as ShadcnButton, buttonVariants } from "../components/ui/button.tsx";
import { Checkbox as ShadcnCheckbox } from "../components/ui/checkbox.tsx";
import { Input as ShadcnInput } from "../components/ui/input.tsx";
import { Label } from "../components/ui/label.tsx";
import { Textarea as ShadcnTextarea } from "../components/ui/textarea.tsx";
import { cx } from "./cx.ts";

type Variant = "primary" | "secondary" | "ghost";

const SHADCN_VARIANT = {
  primary: "default",
  secondary: "outline",
  ghost: "ghost",
} as const satisfies Record<Variant, ComponentProps<typeof ShadcnButton>["variant"]>;

export function Button({ variant = "secondary", type = "button", className, ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return (
    <ShadcnButton
      type={type}
      variant={SHADCN_VARIANT[variant]}
      className={cx("button", className)}
      data-variant={variant}
      {...props}
    />
  );
}

export function ButtonLink({ variant = "secondary", className, ...props }: LinkProps & { variant?: Variant }) {
  return (
    <Link
      className={cx(buttonVariants({ variant: SHADCN_VARIANT[variant] }), "button", className)}
      data-slot="button"
      data-variant={variant}
      {...props}
    />
  );
}

/** A square button showing only an icon. The label is its accessible name and hover text. */
export function IconButton({ label, variant = "ghost", className, ...props }: Omit<ComponentProps<typeof Button>, "aria-label" | "title"> & { label: string }) {
  return (
    <ShadcnButton
      variant={SHADCN_VARIANT[variant]}
      size="icon"
      className={cx("button", "icon-button", className)}
      data-variant={variant}
      aria-label={label}
      title={label}
      {...props}
    />
  );
}

/**
 * Labels a single control. The control receives the generated id and error wiring
 * through a render function so every input on every form is labelled the same way.
 */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: (props: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode;
}) {
  const id = useId();
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className="field">
      <Label className="field-label" htmlFor={id}>
        {label}
      </Label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy })}
      {hint && (
        <span className="field-hint" id={`${id}-hint`}>
          {hint}
        </span>
      )}
      {error && (
        <span className="field-error" id={`${id}-error`}>
          {error}
        </span>
      )}
    </div>
  );
}

export const Input = ({ className, ...props }: ComponentProps<"input">) => <ShadcnInput className={cx("control", className)} {...props} />;
export const Textarea = ({ className, ...props }: ComponentProps<"textarea">) => <ShadcnTextarea className={cx("control", className)} {...props} />;

export function Checkbox({ label, checked, defaultChecked, disabled, onChange, className, ...props }: Omit<ComponentProps<"input">, "type"> & { label: ReactNode }) {
  const [uncontrolledChecked, setUncontrolledChecked] = useState(Boolean(defaultChecked));
  const isChecked = checked ?? uncontrolledChecked;

  return (
    <Label className="checkbox" data-disabled={disabled || undefined}>
      <input
        type="checkbox"
        className={cx("peer sr-only", className)}
        checked={checked}
        defaultChecked={defaultChecked}
        disabled={disabled}
        onChange={(event) => {
          if (checked === undefined) setUncontrolledChecked(event.currentTarget.checked);
          onChange?.(event);
        }}
        {...props}
      />
      <ShadcnCheckbox
        aria-hidden="true"
        tabIndex={-1}
        checked={isChecked}
        disabled={disabled}
        className="pointer-events-none peer-focus-visible:border-ring peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50"
      />
      <span>{label}</span>
    </Label>
  );
}

/** Text shown under a form when a request fails. Announced to screen readers. */
export function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <Alert variant="destructive" className="field-error">
      <AlertDescription>{error instanceof Error ? error.message : String(error)}</AlertDescription>
    </Alert>
  );
}
