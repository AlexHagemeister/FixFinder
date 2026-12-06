import { useRef } from "react";
import { Outlet } from "react-router";
import { useReportFlow } from "../flow/flow-context.ts";
import { Dock } from "../ui/index.ts";
import { PhotoInput } from "./PhotoInput.tsx";

// The tab bar's three tabs, in the prototype's order (design/system/prototype.html).
const TABS = [
  { to: "/", label: "Home", icon: "home" as const },
  { to: "/reports", label: "My activity", icon: "list" as const },
  { to: "/settings", label: "Settings", icon: "sliders" as const },
];

// Lays out a main screen above the dock: the tab bar, and the camera button that starts a report from any tab. The
// tab bar marks the current tab (Nielsen 1), and the camera button sits at the bottom edge in thumb reach (Fitts's
// law). Only Home, My activity, and Settings sit inside it, so the report flow's screens (Result, Location needed,
// Describe it yourself) have no tab bar: a tap on a tab cannot drop a report in progress. Finishing or cancelling a
// report lands on Home, which brings the dock back.
export function TabScreens() {
  const { startReport } = useReportFlow();
  const photoInput = useRef<HTMLInputElement>(null);

  return (
    <div className="tabbed">
      <Outlet />
      {/* The camera button opens the phone's own photo menu through the hidden file input, without forcing the camera,
          so the user takes a photo or chooses one there (issue #125). Either goes through the report flow, and the photo
          stays on the phone. */}
      <Dock tabs={TABS} onPhoto={() => photoInput.current?.click()} />
      <PhotoInput ref={photoInput} onPick={startReport} source="library" />
    </div>
  );
}
