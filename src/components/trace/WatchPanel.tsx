import { useEffect, useId, useRef, useState } from 'react';
import { count } from '@/lib/trace/annotate';
import type { Law } from '@/lib/trace/law';
import { sayFrames } from '@/lib/trace/clock';
import type { WatchReport } from '@/lib/trace/search';
import { PARTICLES } from '@/lib/trace/session';
import type { Language } from '@/lib/trace/twin';
import { createLookout, EXAMPLES, HORIZON, LONGEST, watchFor, type Lookout } from '@/lib/trace/watch';

/** Typing pauses this long before what was typed is tried, ms. */
const SETTLE = 350;

type PanelProps = {
  /** The condition, kept by the page: it outlives the panel. */
  text: string;
  onText: (text: string) => void;
  language: Language;
  law: Law | null;
  playing: boolean;
  report: WatchReport | null;
  onLookout: (lookout: Lookout | null) => void;
};

/** What the lookout knows, in words that need not change with every frame. */
function Outlook({ report, playing }: { report: WatchReport; playing: boolean }) {
  const { next, stopped, holding, asked, ahead } = report;
  const [gpu, setGpu] = useState<{ of: WatchReport['stopped']; says: boolean | null } | null>(null);
  useEffect(() => {
    let stale = false;
    void stopped?.gpu.then((says) => !stale && setGpu({ of: stopped, says }));
    return () => void (stale = true);
  }, [stopped]);

  if (stopped) {
    const { at, foretold, reborn } = stopped;
    const says = gpu?.of === stopped ? gpu.says : null;
    return (
      <p>
        <span role="status"><strong>Stopped at frame {count(at.frame)}.</strong> It came true for particle {count(at.index)}{at.count > 1 && ` and ${count(at.count - 1)} more`}{foretold > 0 && `, as foretold ${sayFrames(foretold)} before`}.</span>
        {reborn && ' In that frame it began a new life elsewhere. The ring is where it was.'}
        {says !== null && (says ? ' On the GPU’s own numbers it is true as well.' : ' On the GPU’s own numbers it is not true yet: they are a hair away.')} Play goes on to the next.
      </p>
    );
  }
  return (
    <p>
      <span role="status">{next ? <><strong>Particle {count(next.index)}, at frame {count(next.frame)}.</strong> The ring in the picture marks the place where it will be then. {playing ? 'The field will stop there.' : 'Play, and the field will stop there.'}</>
        : ahead < HORIZON ? <><strong>Looking ahead.</strong> Nothing yet.</>
        : <><strong>Not in the next {HORIZON / 60} seconds.</strong> The lookout goes on.</>}</span>
      {holding > 0 && (holding === asked ? ' It is true of all of them already. The field stops when it becomes true.' : ` It is true of ${count(holding)} now, marked in the picture.`)}
      {asked < PARTICLES && ` Only ${count(asked)} particles are looked out for: this processor cannot keep up with more.`}
    </p>
  );
}

/** Where a condition is written, and what will come of it. */
export default function WatchPanel({ text, onText, language, law, playing, report, onLookout }: PanelProps) {
  const id = useId();
  const [refused, setRefused] = useState<string | null>(null);
  const settle = useRef(0);

  useEffect(() => {
    let stale = false;
    if (!text.trim()) {
      setRefused(null);
      onLookout(null);
      return;
    }
    const timer = setTimeout(async () => {
      settle.current = SETTLE;
      try {
        const lookout = await createLookout(watchFor(text, language, law?.source[language]), PARTICLES);
        if (stale) return;
        setRefused(null);
        onLookout(lookout);
      } catch (error) {
        if (stale) return;
        onLookout(null);
        setRefused(error instanceof Error && error.name === 'ShaderError' ? `${error.message.replace(/^1:(\d+) /, 'At character $1: ')}.` : 'The site’s compiler could not follow it.');
      }
    }, settle.current);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [text, language, law, onLookout]);

  // Closing the panel ends the watch.
  useEffect(() => () => onLookout(null), [onLookout]);

  return (
    <div className="watch">
      <label className="t-meta" htmlFor={`${id}-text`}>Stop when, for any particle,</label>
      <input
        id={`${id}-text`}
        className="law__text"
        aria-describedby={`${id}-verdict`}
        aria-invalid={!!refused}
        value={text}
        placeholder={EXAMPLES[0].text}
        maxLength={LONGEST}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        onChange={(event) => onText(event.target.value)}
      />
      <div className="law__buttons" role="group" aria-label="Start from">
        {EXAMPLES.map((example) => (
          <button key={example.name} type="button" className="playground__reset t-meta" onClick={() => onText(example.text)}>{example.name}</button>
        ))}
      </div>
      <div className="law__verdict" id={`${id}-verdict`}>
        {!text.trim() ? <p>Any condition in the shader’s own words. The field stops when it comes true for a particle, and you will be told beforehand.</p>
          : refused ? <p><span role="status"><strong>Not yet.</strong> {refused}</span></p>
          : report ? <Outlook report={report} playing={playing} />
          : <p>…</p>}
      </div>
    </div>
  );
}
