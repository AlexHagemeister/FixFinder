import { useNavigate } from "react-router";
import { Display, Group, GroupRow, Screen } from "../ui/index.ts";

// Settings: FixFinder's own settings screen (the phone's settings are "the Settings app"). FixFinder has no settings
// yet, so these are sample rows from the design-system prototype. They don't open anything, so they have no chevron:
// a row that looks tappable and does nothing is a false signifier.

const SAMPLE_SETTINGS = [
  { icon: "mail" as const, name: "Reports are sent from", value: "Your email" },
  { icon: "pin" as const, name: "Location", value: "Asked when you report" },
  { icon: "contrast" as const, name: "Appearance", value: "Dark" },
];

export function Settings() {
  const navigate = useNavigate();
  return (
    <Screen label="Settings">
      <Display>Settings</Display>
      <Group label="Sample settings">
        {SAMPLE_SETTINGS.map((setting) => (
          <GroupRow key={setting.name} icon={setting.icon} title={setting.name} value={setting.value} />
        ))}
      </Group>
      <Group label="About">
        <GroupRow icon="user" title="Privacy" onClick={() => navigate("/privacy", { state: { backLabel: "Settings" } })} />
      </Group>
    </Screen>
  );
}
