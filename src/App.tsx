import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { NavLink, Route, Routes, useLocation, useParams } from "react-router";
import { ApiError, api, queryClient, useApi } from "./api.ts";
import { AiPanel } from "./pages/AiPanel.tsx";
import { CampaignPage } from "./pages/CampaignPage.tsx";
import { CampaignsPage } from "./pages/CampaignsPage.tsx";
import { ComparePage } from "./pages/ComparePage.tsx";
import { EventPanel } from "./pages/EventPanel.tsx";
import { EventsPage } from "./pages/EventsPage.tsx";
import { LocationPage, LocationsPage } from "./pages/LocationsPage.tsx";
import { LoginPage } from "./pages/LoginPage.tsx";
import { NewCampaignPage } from "./pages/NewCampaignPage.tsx";
import { OverviewPage } from "./pages/OverviewPage.tsx";
import { RespondPage } from "./pages/RespondPage.tsx";
import { SettingsPage } from "./pages/SettingsPage.tsx";
import { StaffPage } from "./pages/StaffPage.tsx";
import { THEMES, THEME_LABEL, type Theme, useTheme } from "./theme.ts";
import { Button, Field, Select } from "./ui/controls.tsx";
import { Loading } from "./ui/data.tsx";

type Me = { email: string; agency: { name: string; logo_data_url: string | null } };

const NAV = [
  { to: "/", label: "Overview", end: true },
  { to: "/campaigns", label: "Campaigns" },
  { to: "/events", label: "Events" },
  { to: "/locations", label: "Locations" },
  { to: "/staff", label: "Staff" },
];

export function App() {
  const location = useLocation();
  if (location.pathname.startsWith("/respond/")) {
    return (
      <Routes>
        <Route path="/respond/:token" element={<RespondPage />} />
      </Routes>
    );
  }
  return <AuthedApp />;
}

function AuthedApp() {
  const me = useApi<Me>("/me");
  if (me.isPending) return <Loading />;
  if (me.error instanceof ApiError && me.error.status === 401) return <LoginPage />;
  if (!me.data) return <p role="alert">Couldn't reach the server. Refresh to try again.</p>;
  return <Shell me={me.data} />;
}

function ThemePicker() {
  const [theme, setTheme] = useTheme();
  return (
    <div className="nav-meta">
      <Field label="Appearance">
        {(p) => (
          <Select {...p} value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
            {THEMES.map((t) => (
              <option key={t} value={t}>
                {THEME_LABEL[t]}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </div>
  );
}

/** Campaign pages keep selection and dialog state, so each campaign gets a fresh instance. */
function CampaignRoute() {
  const { id } = useParams();
  return <CampaignPage key={id} />;
}

function Shell({ me }: { me: Me }) {
  const [navOpen, setNavOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const location = useLocation();
  const navRef = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const logout = useMutation({
    mutationFn: () => api("/logout", { method: "POST" }),
    onSuccess: () => queryClient.clear(),
  });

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
        <span className="bold">{me.agency.name}</span>
        <Button ref={menuButton} variant="ghost" aria-expanded={navOpen} aria-controls="sidebar" onClick={() => setNavOpen((o) => !o)}>
          Menu
        </Button>
      </header>
      {navOpen && <button type="button" className="nav-scrim" aria-label="Close menu" tabIndex={-1} onClick={() => setNavOpen(false)} />}
      <nav ref={navRef} id="sidebar" className="sidebar" data-open={navOpen} aria-label="Main">
        <div className="sidebar-brand">{me.agency.name}</div>
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className="nav-link">
            {n.label}
          </NavLink>
        ))}
        <div className="sidebar-foot">
          <button type="button" className="nav-link button-reset" aria-expanded={aiOpen} onClick={() => setAiOpen(true)}>
            Ask a question
          </button>
          <NavLink to="/settings" className="nav-link">
            Settings
          </NavLink>
          <ThemePicker />
          <button type="button" className="nav-link button-reset" onClick={() => logout.mutate(undefined)}>
            Sign out
          </button>
          <span className="small muted nav-meta">{me.email}</span>
        </div>
      </nav>
      <main id="main" className="main" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/campaigns" element={<CampaignsPage />} />
          <Route path="/campaigns/new" element={<NewCampaignPage />} />
          <Route path="/campaigns/:id" element={<CampaignRoute />} />
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/locations" element={<LocationsPage />} />
          <Route path="/locations/:id" element={<LocationPage />} />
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
