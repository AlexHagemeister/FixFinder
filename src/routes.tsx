import type { RouteObject } from "react-router";
import { ReportFlow } from "./flow/ReportFlow.tsx";
import { RabbleSession } from "./rabbles/RabbleSession.tsx";
import { SignIn } from "./signin/SignIn.tsx";
import { ToastProvider } from "./ui/index.ts";
import { DescribeYourself } from "./screens/DescribeYourself.tsx";
import { CheckReport } from "./screens/CheckReport.tsx";
import { Home } from "./screens/Home.tsx";
import { LocationNeeded } from "./screens/LocationNeeded.tsx";
import { MyReports } from "./screens/MyReports.tsx";
import { Privacy } from "./screens/Privacy.tsx";
import { ProblemUpdateHistory } from "./screens/ProblemUpdates.tsx";
import { CommunityPage } from "./screens/Rabble.tsx";
import { ReportDetail } from "./screens/ReportDetail.tsx";
import { Result } from "./screens/Result.tsx";
import { Sent } from "./screens/Sent.tsx";
import { Settings } from "./screens/Settings.tsx";
import { StartCampaign } from "./screens/StartCampaign.tsx";
import { TabScreens } from "./screens/TabBar.tsx";

// One entry per screen. ReportFlow wraps them all and holds the report in progress. SignIn, around it, holds the
// sign-in prompt and picks an action back up after Google. ToastProvider, around that, is the app's one toast slot. The main screens sit inside
// TabScreens, which adds the tab bar. The report flow's screens sit outside it, so the tab bar hides during a report.
export const routes: RouteObject[] = [
  {
    element: <RabbleSession><ToastProvider><SignIn><ReportFlow /></SignIn></ToastProvider></RabbleSession>,
    children: [
      {
        element: <TabScreens />,
        children: [
          { path: "/", element: <Home /> },
          { path: "/reports", element: <MyReports /> },
          { path: "/settings", element: <Settings /> },
        ],
      },
      { path: "/describe", element: <DescribeYourself /> },
      { path: "/location-needed", element: <LocationNeeded /> },
      { path: "/result", element: <Result /> },
      { path: "/report", element: <CheckReport /> },
      // A rabble's, campaign's, or problem's own page (#44). Outside the tab bar.
      // One report the user sent, opened from Home's Your latest reports. Outside the tab bar, like the pages below.
      { path: "/reports/:id", element: <ReportDetail /> },
      { path: "/updates/:id", element: <ProblemUpdateHistory /> },
      { path: "/rabble/:id", element: <CommunityPage kind="Rabble" /> },
      { path: "/campaign/new", element: <StartCampaign /> },
      { path: "/campaign/:id", element: <CommunityPage kind="Campaign" /> },
      { path: "/problem/:id", element: <CommunityPage kind="Problem" /> },
      { path: "/sent", element: <Sent /> },
      // What FixFinder keeps and who sees it. Google's sign-in consent screen links here (#74), so it opens directly too.
      { path: "/privacy", element: <Privacy /> },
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
