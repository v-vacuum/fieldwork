import type { ReactNode } from "react";
import { Link, type LinkProps } from "react-router";
import { BackIcon } from "./icons.tsx";
import { useLiveSearchParams } from "./searchParams.ts";

export function PageHeader({
  title,
  titleAction,
  eyebrow,
  back,
  meta,
  actions,
}: {
  title: ReactNode;
  /** A control right after the title, like a switcher. */
  titleAction?: ReactNode;
  eyebrow?: ReactNode;
  /** The page one level up. Renders as a back button above the title. */
  back?: { to: LinkProps["to"]; label: string };
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div className="page-header-text">
        {back && (
          <Link to={back.to} className="back-link no-print">
            <BackIcon aria-hidden="true" />
            {back.label}
          </Link>
        )}
        {eyebrow && <span className="small muted">{eyebrow}</span>}
        {titleAction ? (
          <div className="page-title">
            <h1>{title}</h1>
            {titleAction}
          </div>
        ) : (
          <h1>{title}</h1>
        )}
        {meta && <div className="row muted">{meta}</div>}
      </div>
      {actions && <div className="row no-print">{actions}</div>}
    </header>
  );
}

export function Section({
  title,
  actions,
  level = 2,
  children,
}: {
  title: ReactNode;
  actions?: ReactNode;
  level?: 2 | 3;
  children: ReactNode;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <section className="section">
      <div className="spread">
        <Heading>{title}</Heading>
        {actions && <div className="row no-print">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

/** Tabs backed by a search param so each tab is linkable and survives reloads. */
export function useTab<T extends string>(tabs: readonly T[], param = "tab"): T {
  const [params] = useLiveSearchParams();
  const value = params.get(param) as T | null;
  return value && tabs.includes(value) ? value : tabs[0];
}

export function Tabs<T extends string>({
  tabs,
  labels,
  current,
  param = "tab",
}: {
  tabs: readonly T[];
  labels: Record<T, string>;
  current: T;
  param?: string;
}) {
  const [params] = useLiveSearchParams();
  return (
    <nav className="tabs no-print" aria-label="Sections">
      {tabs.map((t) => {
        const next = new URLSearchParams(params);
        next.set(param, t);
        next.delete("event");
        return (
          <Link key={t} className="tab" to={{ search: next.toString() }} aria-current={t === current ? "page" : undefined}>
            {labels[t]}
          </Link>
        );
      })}
    </nav>
  );
}
