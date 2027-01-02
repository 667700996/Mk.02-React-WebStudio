/** Whether the page's link carries a flow that somebody wrote (see `trace/law.ts`). */
export const hasFlow = () => window.location.hash.startsWith('#flow=');

/** What the address said when the page last read it or wrote it. */
let known = '';

/** Keeps what is on the page in its address. */
export function writeAddress(hash: string) {
  known = hash;
  const { pathname, search } = window.location;
  window.history.replaceState(window.history.state, '', `${pathname}${search}${hash}`);
}

/**
 * Tells when the address of the open page comes to carry another flow, shader, question, chip, plot or function, or none any more: by a
 * pasted link, a way back, or a link to the page itself. None of these loads anything. A hash that
 * names a part of the page changes nothing.
 */
export function followAddress(tell: (hash: string) => void): () => void {
  known = window.location.hash;
  const { pathname } = window.location;
  const look = () => {
    const { hash } = window.location;
    if (window.location.pathname !== pathname || hash === known || !/^(#(flow|shader|ask|chip|plot|fn)=.*)?$/.test(hash)) return;
    known = hash;
    tell(hash);
  };
  // Not every change of the address is an event of the window's. The newer interface has them all.
  const { navigation } = window as { navigation?: EventTarget };
  window.addEventListener('hashchange', look);
  navigation?.addEventListener('currententrychange', look);
  return () => {
    window.removeEventListener('hashchange', look);
    navigation?.removeEventListener('currententrychange', look);
  };
}

/** The simplest way to put the flow of another address in force is to begin again. */
export const followFlowLinks = () => followAddress(() => window.location.reload());
