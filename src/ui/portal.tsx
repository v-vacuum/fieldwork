import { createContext, use } from "react";

/**
 * Where popups mount. A modal <dialog> sits in the browser's top layer and makes the rest of
 * the page inert, so popups opened inside one have to live inside it too.
 */
const PortalContext = createContext<HTMLElement | null>(null);

export const PortalProvider = PortalContext;
export const usePortalContainer = () => use(PortalContext) ?? undefined;

const EDGE_PADDING = 8;

/** Shared placement for every popup: fixed, so it isn't clipped by scrolling containers or dialogs. */
export const POPUP_POSITION = {
  className: "popup-positioner isolate z-50",
  positionMethod: "fixed",
  sideOffset: 4,
  collisionPadding: EDGE_PADDING,
} as const;
