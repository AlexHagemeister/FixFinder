import type { RouteObject } from "react-router";
import { ReportFlow } from "./flow/ReportFlow.tsx";
import { DescribeYourself } from "./screens/DescribeYourself.tsx";
import { CheckReport } from "./screens/CheckReport.tsx";
import { Home } from "./screens/Home.tsx";
import { LocationNeeded } from "./screens/LocationNeeded.tsx";
import { MyReports } from "./screens/MyReports.tsx";
import { CommunityPage } from "./screens/Rabble.tsx";
import { Result } from "./screens/Result.tsx";
import { Settings } from "./screens/Settings.tsx";
import { TabScreens } from "./screens/TabBar.tsx";
import { Working } from "./screens/Working.tsx";

// One entry per screen. ReportFlow wraps them all and holds the report in progress. The main screens sit inside
// TabScreens, which adds the tab bar. The report flow's screens sit outside it, so the tab bar hides during a report.
export const routes: RouteObject[] = [
  {
    element: <ReportFlow />,
    children: [
      {
        element: <TabScreens />,
        children: [
          { path: "/", element: <Home /> },
          { path: "/reports", element: <MyReports /> },
          { path: "/settings", element: <Settings /> },
        ],
      },
      { path: "/working", element: <Working /> },
      { path: "/describe", element: <DescribeYourself /> },
      { path: "/location-needed", element: <LocationNeeded /> },
      { path: "/result", element: <Result /> },
      { path: "/report", element: <CheckReport /> },
      // A rabble's, campaign's, or problem's own page, with FixFinder's summary at the top (#44). Outside the tab bar.
      { path: "/rabble/:id", element: <CommunityPage kind="Rabble" /> },
      { path: "/campaign/:id", element: <CommunityPage kind="Campaign" /> },
      { path: "/problem/:id", element: <CommunityPage kind="Problem" /> },
    ],
  },
  // The parts page shows every part of the design system (src/ui). It sits outside ReportFlow, so opening it never
  // touches a report in progress. It loads on its own, so the app's main bundle doesn't carry it.
  {
    path: "/parts",
    lazy: async () => ({ Component: (await import("./ui/PartsPage.tsx")).PartsPage }),
    // Shown for the moment the page's code loads when /parts is opened directly.
    HydrateFallback: () => null,
  },
];
