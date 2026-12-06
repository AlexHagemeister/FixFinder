import { NavLink } from "react-router";
import { Icon, type IconName } from "./Icon.tsx";

/**
 * The bottom of Home, My activity, and Settings: the tab bar with the photo button beside it. It hides during the
 * report flow, so a tap on a tab can't drop a report in progress. Put it in a Screen's `footer`.
 */
export function Dock({ tabs, onPhoto }: { tabs: { to: string; label: string; icon: IconName }[]; onPhoto: () => void }) {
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
      <PhotoButton onPhoto={onPhoto} />
    </div>
  );
}

/**
 * The round camera button. One tap opens the phone's own photo menu (take a photo or choose one) through a hidden file
 * input, so there's no menu of ours in front of it: an iPhone always shows its own menu for a photo, and a second one
 * would offer the same choices twice (issue #125). On a computer it opens the file picker.
 */
export function PhotoButton({ onPhoto }: { onPhoto: () => void }) {
  return (
    <div className="ui-photo">
      <button type="button" className="ui-fab" aria-label="Add a photo" onClick={onPhoto}>
        <Icon name="camera" size={24} />
      </button>
    </div>
  );
}
