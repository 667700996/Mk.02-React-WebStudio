'use client';

import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { assembleWeb, type WebScene } from '@/components/decide/scene';
import StageView, { type StageHandle } from '@/components/stage/StageView';
import type { News } from '@/decide/decide.worker';

export type WebHandle = { take(news: News): void };

type WebProps = {
  ref: Ref<WebHandle>;
  /** What the picture shows, for those who do not see it. */
  says: string;
  /** Whether there is a question, but nothing in it to be drawn. */
  empty: boolean;
};

/** The web of the question, turned by hand and lit by the search. */
export default function Web({ ref, says, empty }: WebProps) {
  const stageRef = useRef<StageHandle<WebScene>>(null);
  const [names, setNames] = useState<readonly string[]>([]);
  useImperativeHandle(ref, () => ({
    take(news) {
      stageRef.current?.tell((scene, still) => scene.take(news, still));
      if (news.kind === 'web') setNames(news.names);
    },
  }), []);
  return (
    <StageView
      ref={stageRef}
      assemble={assembleWeb}
      says={`${says} Enter names one variable after the other.`}
      nameOf={(dot) => names[dot]}
      walk={(_, dot, by) => (names.length ? (Math.max(dot, by > 0 ? -1 : 0) + by + names.length) % names.length : -1)}
      empty={empty && 'Nothing here stands in the way of anything else, so there is no web to draw.'}
      failing="This browser cannot draw the web of the question. The search and its proof go on without it."
    />
  );
}
