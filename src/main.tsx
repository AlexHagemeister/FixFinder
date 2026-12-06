import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import { registerSW } from "virtual:pwa-register";
// Starts listening for Chrome's install prompt before React mounts, since it can fire before Home renders (#58).
import "./install/install-prompt.ts";
import { routes } from "./routes.tsx";
// The design system's font and tokens (src/ui) load first, so the older classes in styles.css can use its --ui-* tokens.
// Fonts are bundled with the app, so it makes no third-party requests.
import "./ui/index.ts";
import "./styles.css";

// Registers the service worker as soon as the page loads, instead of after the window's load event. When a new build
// takes over, the plugin's autoUpdate mode reloads the page, so a phone shows the new build on the first open after a
// deploy. A report on the Location needed screen survives that reload through its saved photo.
registerSW({ immediate: true });

// iOS Safari has long applied :active only on pages with a touch listener, and every pressed state in src/ui/ui.css is
// :active. This empty, passive listener makes sure presses show there; it never delays scrolling or a tap.
document.addEventListener("touchstart", () => {}, { passive: true });

const router = createBrowserRouter(routes);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
