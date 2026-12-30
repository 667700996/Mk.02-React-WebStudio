/** Whether the page's link carries a flow that somebody wrote (see `trace/law.ts`). */
export const hasFlow = () => window.location.hash.startsWith('#flow=');

/** Pasting such a link over the address of an open page changes the hash and loads nothing, so load it here. */
export function followFlowLinks(): () => void {
  let current = hasFlow() ? window.location.hash : '';
  const reload = () => {
    if (!hasFlow() || window.location.hash === current) return; // Back from another part of the page: it still runs.
    current = window.location.hash;
    window.location.reload();
  };
  window.addEventListener('hashchange', reload);
  return () => window.removeEventListener('hashchange', reload);
}
