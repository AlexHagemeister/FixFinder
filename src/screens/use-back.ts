import { useLocation, useNavigate } from "react-router";

/** Where a page was opened from, passed as router state, so its Back button can say where it goes (Nielsen 1). */
export interface OpenedFrom {
  backLabel: string;
}

/**
 * The Back button for a page that opens from more than one place. Opened with `state: { backLabel }` it goes back
 * one step and says where to; opened directly (a shared link, a reload) it goes to `fallbackPath`.
 */
export function useBack(fallbackLabel: string, fallbackPath: string) {
  const navigate = useNavigate();
  const state = useLocation().state as OpenedFrom | null;
  if (state?.backLabel) return { label: state.backLabel, go: () => navigate(-1) };
  return { label: fallbackLabel, go: () => navigate(fallbackPath) };
}
