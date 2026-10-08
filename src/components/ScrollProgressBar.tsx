/** A hairline driven entirely by CSS scroll timelines — zero JavaScript, zero main-thread cost. */
export default function ScrollProgressBar() {
  return <div className="scroll-progress" aria-hidden="true" />;
}
