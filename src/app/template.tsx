/** Re-mounts per navigation so each route gets a quiet fade-in. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="route-frame">{children}</div>;
}
