import Link from 'next/link';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Beginnings from '@/components/trace/Beginnings';
import CopyLink from '@/components/trace/CopyLink';
import { writeAddress } from '@/lib/linkedFlow';
import { asPicture } from '@/lib/trace/flowPicture';
import { enact, EXAMPLES, SHIPPED, shippedBody, shippedLaw, toHash, type Law } from '@/lib/trace/law';
import { toShaderHash } from '@/lib/trace/shaderLink';
import type { Language } from '@/lib/trace/twin';

/** What is being written in each language and is not in force. `mine`: what the visitor typed last, in force or not. */
export type Drafts = Partial<Record<Language, string>> & { mine?: Partial<Record<Language, string>> };

type EditorProps = {
  language: Language;
  /** The flow in force, or null for the site's own. */
  law: Law | null;
  /** Kept outside, so that an unfinished line survives a closed editor and a look at the other language. */
  drafts: Drafts;
  /** Puts a flow in force. False if another overtook it. Rejects if the GPU will not have it. */
  onLaw: (law: Law) => Promise<boolean>;
};

type Verdict = { kind: 'shipped' } | { kind: 'refused'; message: string } | { kind: 'force'; ms?: number };

const SETTLE = 350;
const OTHER = { wgsl: 'GLSL', glsl: 'WGSL' } as const;

const inForce = (law: Law | null, language: Language) => law?.body[language] ?? shippedBody(language);
const isPlain = (law: Law | null) => !law || law.body[law.written].trim() === shippedBody(law.written);

/** Compiles the text, or says in a sentence what is wrong with it. */
function compile(text: string, language: Language): Law | string {
  if (text.trim() === shippedBody(language)) return shippedLaw();
  try {
    return enact(text, language);
  } catch (error) {
    const { message, line, column } = error as { message: string; line?: number; column?: number };
    return line ? `Line ${line}, column ${column}: ${message.replace(/^\d+:\d+ /, '')}.` : 'The site’s compiler could not follow it.';
  }
}

/** Where a flow is written: one function, from which the whole field follows. */
export default function LawEditor({ language, law, drafts, onLaw }: EditorProps) {
  const id = useId();
  const [text, setText] = useState(() => drafts[language] ?? inForce(law, language));
  const [shown, setShown] = useState(language);
  const [verdict, setVerdict] = useState<Verdict>({ kind: isPlain(law) ? 'shipped' : 'force' });
  const latest = useRef({ law, onLaw });
  /** What was written last and has not been tried yet. */
  const waiting = useRef<{ text: string; language: Language } | null>(null);
  useEffect(() => {
    latest.current = { law, onLaw };
  });

  // The other language's text is the compiler's translation, and says the same.
  if (shown !== language) {
    setShown(language);
    setText(drafts[language] ?? inForce(law, language));
  }

  const write = (next: string) => {
    drafts[language] = next;
    setText(next);
  };

  useEffect(() => {
    let stale = false;
    const settled = () => setVerdict({ kind: isPlain(latest.current.law) ? 'shipped' : 'force' });

    const put = async ({ text: written, language: from }: { text: string; language: Language }) => {
      waiting.current = null;
      const started = performance.now();
      const next = compile(written, from);
      const ms = performance.now() - started;
      const here = from === language;
      if (typeof next === 'string') return here ? setVerdict({ kind: 'refused', message: next }) : settled();
      const done = await latest.current.onLaw(next).catch(() => null);
      if (stale || done === false) return;
      if (done === null) return here ? setVerdict({ kind: 'refused', message: 'This GPU’s own compiler refused it.' }) : settled();
      delete drafts.wgsl;
      delete drafts.glsl;
      const plain = isPlain(next);
      setVerdict(plain ? { kind: 'shipped' } : { kind: 'force', ms });
      if (!here) setText(next.body[language]);
      writeAddress(plain ? '' : toHash(written, from));
    };

    let timer: ReturnType<typeof setTimeout> | undefined;
    if (waiting.current && waiting.current.language !== language) {
      // The language was changed before the last edit had settled. It still counts.
      void put(waiting.current);
    } else if (text === inForce(latest.current.law, language)) {
      waiting.current = null;
      delete drafts[language];
      settled();
    } else {
      const edit = (waiting.current = { text, language });
      timer = setTimeout(() => void put(edit), SETTLE);
    }
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [text, language, drafts]);

  const plain = isPlain(law);
  const refused = verdict.kind === 'refused';
  const beginnings = useMemo(() => [{ name: 'As shipped', body: shippedBody('wgsl') }, ...EXAMPLES].map(({ name, body }) => ({ name, text: language === 'wgsl' ? body : name === 'As shipped' ? shippedBody('glsl') : enact(body, 'wgsl').body.glsl })), [language]);

  return (
    <div className="law" id="law">
      <p className="t-meta law__lead" id={`${id}-lead`}>
        One function makes the whole field: the potential at a place <code>p</code> and a time <code>t</code>. The particles run along its contours.
      </p>
      <Beginnings of={beginnings} mine={drafts.mine?.[language] ?? null} onChoose={write} />
      <textarea
        className="law__text"
        aria-label={`The potential, in ${language === 'wgsl' ? 'WGSL' : 'GLSL'}`}
        aria-describedby={`${id}-lead ${id}-verdict`}
        aria-invalid={refused}
        value={text}
        rows={6}
        wrap="off"
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        onChange={(event) => {
          drafts.mine = { [language]: event.target.value };
          write(event.target.value);
        }}
      />
      <p className="law__verdict" id={`${id}-verdict`} role="status">
        {verdict.kind === 'shipped' && <><strong>This is the site’s own.</strong> Change a number, or start from another.</>}
        {verdict.kind === 'refused' && <><strong>Not yet.</strong> {verdict.message} The last one that worked goes on.</>}
        {verdict.kind === 'force' && <><strong>In force.</strong> The compiler wrote it in {OTHER[language]} too and <Link href="/source/trace-faults" prefetch={false}>proved</Link> both the same{verdict.ms !== undefined && <>, in {Math.max(1, Math.round(verdict.ms))} ms</>}.</>}
      </p>
      <CopyLink key={text} to={plain ? null : `/trace${toHash(law!.body[law!.written], law!.written)}`} behind={refused}>
        <Link className="playground__reset t-meta" href={plain ? '/' : `/${toHash(law!.body[law!.written], law!.written)}`} prefetch={false}>
          See it on the home page
        </Link>
        <Link className="playground__reset t-meta" href={`/shader${toShaderHash(asPicture((law?.source ?? SHIPPED).glsl))}`} prefetch={false}>
          Debug it as a picture
        </Link>
      </CopyLink>
    </div>
  );
}
