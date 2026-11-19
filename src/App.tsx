import { useEffect, useState } from "react";
import { NavLink, Route, Routes, useLocation } from "react-router";
import { ApiError, api, useAction, useApi } from "./api.ts";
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
import { Button } from "./ui/controls.tsx";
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

function Shell({ me }: { me: Me }) {
  const [navOpen, setNavOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const location = useLocation();
  const logout = useAction(() => api("/logout", { method: "POST" }));

  useEffect(() => setNavOpen(false), [location.pathname]);

  return (
    <div className="shell">
      <div className="mobile-bar">
        <span className="bold">{me.agency.name}</span>
        <Button variant="ghost" aria-expanded={navOpen} aria-controls="sidebar" onClick={() => setNavOpen((o) => !o)}>
          Menu
        </Button>
      </div>
      <nav id="sidebar" className="sidebar" data-open={navOpen} aria-label="Main">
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
          <button type="button" className="nav-link button-reset" onClick={() => logout.mutate(undefined)}>
            Sign out
          </button>
          <span className="small muted nav-meta">{me.email}</span>
        </div>
      </nav>
      <main className="main">
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/campaigns" element={<CampaignsPage />} />
          <Route path="/campaigns/new" element={<NewCampaignPage />} />
          <Route path="/campaigns/:id" element={<CampaignPage />} />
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
