import { Menu as BaseMenu } from "@base-ui/react/menu";
import { Popover as BasePopover } from "@base-ui/react/popover";
import { type ReactElement, type ReactNode, useRef } from "react";
import { Link, type LinkProps } from "react-router";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu.tsx";
import { Popover as ShadcnPopover, PopoverTrigger } from "../components/ui/popover.tsx";
import { POPUP_POSITION, usePortalContainer } from "./portal.tsx";

const POPUP_CLASSES =
  "z-50 origin-(--transform-origin) rounded-lg bg-popover text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95";
const MENU_ITEM_CLASSES =
  "relative flex cursor-default items-center gap-1.5 rounded-md px-1.5 py-1 text-sm outline-none select-none focus:bg-accent focus:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

/** Free-form content anchored to a trigger. `trigger` must render a button. */
export function Popover({
  trigger,
  label,
  open,
  onOpenChange,
  align = "start",
  side = "bottom",
  children,
}: {
  trigger: ReactElement;
  label: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom" | "left" | "right";
  children: ReactNode;
}) {
  const container = usePortalContainer();
  return (
    <ShadcnPopover open={open} onOpenChange={(next) => onOpenChange?.(next)}>
      <PopoverTrigger render={trigger} />
      <BasePopover.Portal container={container}>
        <BasePopover.Positioner {...POPUP_POSITION} align={align} side={side}>
          <BasePopover.Popup className={`popup popup-body ${POPUP_CLASSES} w-72 gap-2.5 p-2.5`} aria-label={label}>
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </ShadcnPopover>
  );
}

type MenuEntry = { label: string; icon?: ReactNode };
export type MenuItem =
  | (MenuEntry & { kind: "action"; onSelect: () => void; disabled?: boolean; tone?: "danger" })
  | (MenuEntry & { kind: "link"; to: LinkProps["to"] })
  /** Another site, opened in a new tab, or a file when `download` is set. */
  | (MenuEntry & { kind: "external"; href: string; download?: boolean })
  | { kind: "separator" };

/** A dropdown of actions and links. `trigger` must render a button. */
export function Menu({ trigger, items, align = "end" }: { trigger: ReactElement; items: MenuItem[]; align?: "start" | "end" }) {
  const container = usePortalContainer();
  const button = useRef<HTMLButtonElement>(null);
  // Runs once the menu is gone and its button has focus again, so a dialog opened from here returns focus to the button.
  const chosen = useRef<(() => void) | null>(null);
  const runChosen = () => {
    const run = chosen.current;
    if (!run) return;
    chosen.current = null;
    button.current?.focus();
    run();
  };
  return (
    <DropdownMenu modal={false} onOpenChangeComplete={(open) => !open && runChosen()}>
      <DropdownMenuTrigger ref={button} render={trigger} />
      <DropdownMenuPortal container={container}>
        <BaseMenu.Positioner {...POPUP_POSITION} align={align}>
          <BaseMenu.Popup className={`popup popup-list ${POPUP_CLASSES} max-h-(--available-height) min-w-32 overflow-y-auto p-1`}>
            {items.map((item, i) => {
              switch (item.kind) {
                case "separator":
                  return <DropdownMenuSeparator key={i} className="popup-separator" />;
                case "link":
                  return (
                    <BaseMenu.LinkItem key={i} className={`option ${MENU_ITEM_CLASSES}`} closeOnClick render={<Link to={item.to} />}>
                      {item.icon}
                      <span className="option-label">{item.label}</span>
                    </BaseMenu.LinkItem>
                  );
                case "external":
                  return (
                    <BaseMenu.LinkItem
                      key={i}
                      className={`option ${MENU_ITEM_CLASSES}`}
                      closeOnClick
                      href={item.href}
                      {...(item.download ? { download: true } : { target: "_blank", rel: "noopener noreferrer" })}
                    >
                      {item.icon}
                      <span className="option-label">{item.label}</span>
                    </BaseMenu.LinkItem>
                  );
                case "action":
                  return (
                    <DropdownMenuItem
                      key={i}
                      className="option"
                      data-danger={item.tone === "danger" || undefined}
                      variant={item.tone === "danger" ? "destructive" : "default"}
                      disabled={item.disabled}
                      onClick={() => {
                        chosen.current = item.onSelect;
                      }}
                    >
                      {item.icon}
                      <span className="option-label">{item.label}</span>
                    </DropdownMenuItem>
                  );
                default: {
                  const exhaustive: never = item;
                  return exhaustive;
                }
              }
            })}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </DropdownMenuPortal>
    </DropdownMenu>
  );
}
