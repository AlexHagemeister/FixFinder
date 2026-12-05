// Leaves the app for another page (Google's sign-in, or a fresh load after sign-out), behind its own module so tests
// can replace it (jsdom cannot navigate).
export function goTo(url: string): void {
  window.location.assign(url);
}
