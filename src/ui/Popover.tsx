import { Menu as BaseMenu } from "@base-ui/react/menu";
import { Popover as BasePopover } from "@base-ui/react/popover";
import { type ReactElement, type ReactNode, useRef } from "react";
import { Link, type LinkProps } from "react-router";
import { POPUP_POSITION, usePortalContainer } from "./portal.tsx";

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
    <BasePopover.Root open={open} onOpenChange={(next) => onOpenChange?.(next)}>
      <BasePopover.Trigger render={trigger} />
      <BasePopover.Portal container={container}>
        <BasePopover.Positioner {...POPUP_POSITION} align={align} side={side}>
          <BasePopover.Popup className="popup popup-body" aria-label={label}>
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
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
    <BaseMenu.Root modal={false} onOpenChangeComplete={(open) => !open && runChosen()}>
      <BaseMenu.Trigger ref={button} render={trigger} />
      <BaseMenu.Portal container={container}>
        <BaseMenu.Positioner {...POPUP_POSITION} align={align}>
          <BaseMenu.Popup className="popup popup-list">
            {items.map((item, i) => {
              switch (item.kind) {
                case "separator":
                  return <BaseMenu.Separator key={i} className="popup-separator" />;
                case "link":
                  return (
                    <BaseMenu.LinkItem key={i} className="option" closeOnClick render={<Link to={item.to} />}>
                      {item.icon}
                      <span className="option-label">{item.label}</span>
                    </BaseMenu.LinkItem>
                  );
                case "external":
                  return (
                    <BaseMenu.LinkItem
                      key={i}
                      className="option"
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
                    <BaseMenu.Item
                      key={i}
                      className="option"
                      data-danger={item.tone === "danger" || undefined}
                      disabled={item.disabled}
                      onClick={() => {
                        chosen.current = item.onSelect;
                      }}
                    >
                      {item.icon}
                      <span className="option-label">{item.label}</span>
                    </BaseMenu.Item>
                  );
                default: {
                  const exhaustive: never = item;
                  return exhaustive;
                }
              }
            })}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}
