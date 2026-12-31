import { useState, type ReactNode } from 'react';

type CopyLinkProps = {
  /** Where on this site, or null while there is nothing to link to. */
  to: string | null;
  /** What is written now does not work, so the link is to what did. */
  behind: boolean;
  /** Other ways to take it along. */
  children?: ReactNode;
};

/** Copies a link that carries what the visitor wrote. Given its text as a key, it forgets that it copied an older one. */
export default function CopyLink({ to, behind, children }: CopyLinkProps) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const copy = () => navigator.clipboard.writeText(`${window.location.origin}${to}`).then(() => setCopied(true), () => setCopied(false));
  return (
    <div className="law__buttons">
      <button type="button" className="playground__reset t-meta" disabled={!to} onClick={() => void copy()}>
        Copy a link to it
      </button>
      {children}
      <span className="t-meta" role="status">
        {copied && (behind ? 'Copied, the last one that worked.' : 'Copied.')}
        {copied === false && 'The browser would not copy it. The address bar holds it, too.'}
      </span>
    </div>
  );
}
