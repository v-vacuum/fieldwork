import { Component, lazy, type ReactNode, Suspense } from "react";

export const StoresMap = lazy(() => import("./StoresMap.tsx"));
export const MiniMap = lazy(() => import("./MiniMap.tsx"));
export const PinMap = lazy(() => import("./PinMap.tsx"));

/** Catches a missing WebGL context or a map chunk that failed to download. */
class MapBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const MapMessage = ({ children }: { children: ReactNode }) => (
  <div className="map">
    <p className="map-message muted">{children}</p>
  </div>
);

const UNAVAILABLE = <MapMessage>The map isn’t available in this browser.</MapMessage>;

/** Holds the map's space while its code loads, and keeps the page working when it can't run. */
export function MapSlot({ fallback = UNAVAILABLE, children }: { fallback?: ReactNode; children: ReactNode }) {
  return (
    <MapBoundary fallback={fallback}>
      <Suspense fallback={<MapMessage>Loading map…</MapMessage>}>{children}</Suspense>
    </MapBoundary>
  );
}
