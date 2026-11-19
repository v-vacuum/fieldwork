import { type ComponentProps, type ReactNode, useId } from "react";
import { Link, type LinkProps } from "react-router";

type Variant = "primary" | "secondary" | "ghost";

export function Button({ variant = "secondary", type = "button", ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button type={type} className="button" data-variant={variant} {...props} />;
}

export function ButtonLink({ variant = "secondary", ...props }: LinkProps & { variant?: Variant }) {
  return <Link className="button" data-variant={variant} {...props} />;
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
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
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

export const Input = (props: ComponentProps<"input">) => <input className="control" {...props} />;
export const Select = (props: ComponentProps<"select">) => <select className="control" {...props} />;
export const Textarea = (props: ComponentProps<"textarea">) => <textarea className="control" {...props} />;

export function Checkbox({ label, ...props }: Omit<ComponentProps<"input">, "type"> & { label: ReactNode }) {
  return (
    <label className="checkbox">
      <input type="checkbox" {...props} />
      <span>{label}</span>
    </label>
  );
}

/** Text shown under a form when a request fails. Announced to screen readers. */
export function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p className="field-error" role="alert">
      {error instanceof Error ? error.message : String(error)}
    </p>
  );
}
