import { useEffect, useRef, useState } from "react";
import { Navigate, NavLink, Route, Routes, useLocation, useParams, useSearchParams } from "react-router";
import type { EventStatus } from "../shared/domain.ts";
import { useApi } from "./api.ts";
import { AiPanel } from "./pages/AiPanel.tsx";
import { CampaignPage } from "./pages/CampaignPage.tsx";
import { CampaignsPage } from "./pages/CampaignsPage.tsx";
import { ComparePage } from "./pages/ComparePage.tsx";
import { EventPanel } from "./pages/EventPanel.tsx";
import { CloseOutPage, EventsPage } from "./pages/EventsPage.tsx";
import { LocationPage, LocationsPage } from "./pages/LocationsPage.tsx";
import { NewCampaignPage } from "./pages/NewCampaignPage.tsx";
import { OverviewPage } from "./pages/OverviewPage.tsx";
import { RespondPage } from "./pages/RespondPage.tsx";
import { SettingsPage } from "./pages/SettingsPage.tsx";
import { StaffPage } from "./pages/StaffPage.tsx";
import { THEMES, THEME_LABEL, type Theme, useTheme } from "./theme.ts";
import { IconButton } from "./ui/controls.tsx";
import { Loading } from "./ui/data.tsx";
import {
  AskIcon,
  CalendarIcon,
  CampaignIcon,
  DarkIcon,
  LightIcon,
  MenuIcon,
  OverviewIcon,
  SettingsIcon,
  StaffIcon,
  StoreIcon,
  SystemIcon,
} from "./ui/icons.tsx";
import { SegmentedControl } from "./ui/SegmentedControl.tsx";

type Agency = { name: string; logo_data_url: string | null };

const NAV = [
  { to: "/", label: "Overview", icon: OverviewIcon, end: true },
  { to: "/campaigns", label: "Campaigns", icon: CampaignIcon },
  { to: "/calendar", label: "Calendar", icon: CalendarIcon },
  { to: "/stores", label: "Stores", icon: StoreIcon },
  { to: "/staff", label: "Staff", icon: StaffIcon },
];

const THEME_ICON: Record<Theme, typeof LightIcon> = { light: LightIcon, dark: DarkIcon, system: SystemIcon };

export function App() {
  const location = useLocation();
  if (location.pathname.startsWith("/respond/")) {
    return (
      <Routes>
        <Route path="/respond/:token" element={<RespondPage />} />
      </Routes>
    );
  }
  return <Workspace />;
}

function Workspace() {
  const agency = useApi<Agency>("/agency");
  if (agency.isPending) return <Loading />;
  if (!agency.data) return <p role="alert">Couldn't reach the server. Refresh to try again.</p>;
  return <Shell agency={agency.data} />;
}

function ThemePicker() {
  const [theme, setTheme] = useTheme();
  const segments = THEMES.map((t) => {
    const Icon = THEME_ICON[t];
    return { value: t, label: THEME_LABEL[t], icon: <Icon aria-hidden="true" /> };
  });
  return <SegmentedControl label="Appearance" segments={segments} value={theme} onChange={setTheme} />;
}

/** Keeps links to the old event list working: its close-out view is now its own page. */
function EventsRedirect() {
  const [params] = useSearchParams();
  const next = new URLSearchParams(params);
  const closingOut = params.get("status") === ("needs_results" satisfies EventStatus);
  if (closingOut) next.delete("status");
  return <Navigate replace to={{ pathname: closingOut ? "/close-out" : "/calendar", search: next.toString() }} />;
}

function LocationsRedirect() {
  const { id } = useParams();
  const { search, hash } = useLocation();
  return <Navigate replace to={{ pathname: id ? `/stores/${id}` : "/stores", search, hash }} />;
}

/** Campaign pages keep selection and dialog state, so each campaign gets a fresh instance. */
function CampaignRoute() {
  const { id } = useParams();
  return <CampaignPage key={id} />;
}

function Shell({ agency }: { agency: Agency }) {
  const [navOpen, setNavOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const location = useLocation();
  const navRef = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => setNavOpen(false), [location.pathname]);

  useEffect(() => {
    if (!navOpen) return;
    navRef.current?.querySelector<HTMLElement>("a, button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setNavOpen(false);
      menuButton.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [navOpen]);

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="mobile-bar">
        <span className="bold">{agency.name}</span>
        <IconButton ref={menuButton} label="Menu" aria-expanded={navOpen} aria-controls="sidebar" onClick={() => setNavOpen((o) => !o)}>
          <MenuIcon aria-hidden="true" />
        </IconButton>
      </header>
      {navOpen && <button type="button" className="nav-scrim" aria-label="Close menu" tabIndex={-1} onClick={() => setNavOpen(false)} />}
      <nav ref={navRef} id="sidebar" className="sidebar" data-open={navOpen} aria-label="Main">
        <div className="sidebar-brand">{agency.name}</div>
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className="nav-link">
            <n.icon aria-hidden="true" />
            {n.label}
          </NavLink>
        ))}
        <div className="sidebar-foot">
          <button type="button" className="nav-link button-reset" aria-expanded={aiOpen} onClick={() => setAiOpen(true)}>
            <AskIcon aria-hidden="true" />
            Ask a question
          </button>
          <NavLink to="/settings" className="nav-link">
            <SettingsIcon aria-hidden="true" />
            Settings
          </NavLink>
          <ThemePicker />
        </div>
      </nav>
      <main id="main" className="main" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/campaigns" element={<CampaignsPage />} />
          <Route path="/campaigns/new" element={<NewCampaignPage />} />
          <Route path="/campaigns/:id" element={<CampaignRoute />} />
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/calendar" element={<EventsPage />} />
          <Route path="/close-out" element={<CloseOutPage />} />
          <Route path="/stores" element={<LocationsPage />} />
          <Route path="/stores/:id" element={<LocationPage />} />
          <Route path="/events" element={<EventsRedirect />} />
          <Route path="/locations" element={<LocationsRedirect />} />
          <Route path="/locations/:id" element={<LocationsRedirect />} />
          <Route path="/staff" element={<StaffPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>
      <EventPanel />
      <AiPanel open={aiOpen} onClose={() => setAiOpen(false)} />
    </div>
  );
}
