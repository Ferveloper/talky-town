/** Next.js calls this hook when a client navigation starts, from a Link or from the router. */
export function onRouterTransitionStart() {
  window.dispatchEvent(new Event("talkytown:navigation-start"));
}
