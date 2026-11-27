import type { ReactNode } from "react";
import { Link, type LinkProps } from "react-router";
import { Tabs as ShadTabs, TabsList, TabsTrigger } from "../components/ui/tabs.tsx";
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
    <header className="page-header gap-4">
      <div className="page-header-text min-w-0 gap-1">
        {back && (
          <Link to={back.to} className="back-link no-print">
            <BackIcon aria-hidden="true" />
            {back.label}
          </Link>
        )}
        {eyebrow && <span className="small muted">{eyebrow}</span>}
        {titleAction ? (
          <div className="page-title gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            {titleAction}
          </div>
        ) : (
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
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
    <section className="section gap-3">
      <div className="spread min-h-8 gap-3">
        <Heading className={level === 2 ? "text-base font-semibold tracking-tight" : "text-sm font-semibold"}>{title}</Heading>
        {actions && <div className="row no-print">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

/** Tabs backed by a search param so each tab is linkable and survives reloads. */
export function useTab<T extends string>(tabs: readonly T[], param = "tab"): T {
  const [params] = useLiveSearchParams();
  const value = params.get(param);
  return tabs.find((tab) => tab === value) ?? tabs[0];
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
    <nav className="no-print" aria-label="Sections">
      <ShadTabs value={current} className="block">
        <TabsList variant="line" className="tabs h-auto w-full justify-start rounded-none p-0">
          {tabs.map((t) => {
            const next = new URLSearchParams(params);
            next.set(param, t);
            next.delete("event");
            return (
              <TabsTrigger
                key={t}
                value={t}
                nativeButton={false}
                className="tab h-auto flex-none rounded-none px-3 py-2 group-data-horizontal/tabs:after:bottom-0"
                render={<Link to={{ search: next.toString() }} />}
                aria-current={t === current ? "page" : undefined}
              >
                {labels[t]}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </ShadTabs>
    </nav>
  );
}
