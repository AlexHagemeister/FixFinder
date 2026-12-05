import { useEffect, useState } from "react";
import { NavLink } from "react-router";
import { Icon, type IconName } from "./Icon.tsx";
import { usePresence } from "./motion.ts";

/**
 * The bottom of Home, My activity, and Settings: the tab bar with the photo button beside it. It hides during the
 * report flow, so a tap on a tab can't drop a report in progress. Put it in a Screen's `footer`.
 */
export function Dock({ tabs, onTakePhoto, onChoosePhoto }: { tabs: { to: string; label: string; icon: IconName }[]; onTakePhoto: () => void; onChoosePhoto: () => void }) {
  return (
    <div className="ui-dock">
      <nav className="ui-tabbar" aria-label="Main">
        {tabs.map((tab) => (
          // `end` keeps "/" from counting as current on every other tab.
          <NavLink key={tab.to} to={tab.to} end className="ui-tab">
            <Icon name={tab.icon} />
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <PhotoButton onTake={onTakePhoto} onChoose={onChoosePhoto} />
    </div>
  );
}

/**
 * The round camera button. One tap opens both ways to start a report, with Take a photo closest to the thumb; the
 * page dims behind it. Tap outside, tap x, or press Escape to close. The dimmed page and the menu fade out as it
 * closes (usePresence).
 */
export function PhotoButton({ onTake, onChoose }: { onTake: () => void; onChoose: () => void }) {
  const [open, setOpen] = useState(false);
  const menu = usePresence(open, null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const pick = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  return (
    <div className={open ? "ui-photo is-open" : "ui-photo"}>
      {menu.present && <div className="ui-scrim" data-state={menu.state} ref={menu.ref} onClick={() => setOpen(false)} />}
      {menu.present && (
        <div className="ui-photo-menu" id="ui-photo-menu" data-state={menu.state} inert={menu.closing}>
          <button type="button" className="is-choose" onClick={pick(onChoose)}>
            <Icon name="image" size={15} />
            Choose a photo
          </button>
          <button type="button" className="is-take" onClick={pick(onTake)}>
            <Icon name="camera" />
            Take a photo
          </button>
        </div>
      )}
      <button type="button" className="ui-fab" aria-label={open ? "Close" : "Add a photo"} aria-expanded={open} aria-controls="ui-photo-menu" onClick={() => setOpen(!open)}>
        <Icon name={open ? "x" : "camera"} size={24} />
      </button>
    </div>
  );
}
