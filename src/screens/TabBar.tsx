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
  const libraryInput = useRef<HTMLInputElement>(null);

  return (
    <div className="tabbed">
      <Outlet />
      {/* Take a photo opens the phone's rear camera through the hidden file input; Choose a photo opens the photos
          already on the phone. Both go through the same report flow, and the photo stays on the phone. */}
      <Dock tabs={TABS} onTakePhoto={() => photoInput.current?.click()} onChoosePhoto={() => libraryInput.current?.click()} />
      <PhotoInput ref={photoInput} onPick={startReport} />
      <PhotoInput ref={libraryInput} onPick={startReport} source="library" />
    </div>
  );
}
