'use client';

import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import { assembleGates, type GateScene, type Moment } from '@/components/silicon/gateScene';
import StageView, { type StageHandle } from '@/components/stage/StageView';
import type { Drawing } from '@/silicon/logic/drawing';

/** More gates than this take a moment to be drawn. */
const SLOW = 1500;

export type GatesHandle = { point(nodes: ReadonlySet<number>): void };

type GatesProps = Moment & {
  ref: Ref<GatesHandle>;
  drawing: Drawing | 'none' | null;
  names: readonly string[];
  says: string;
  onAsk: (node: number, tick: number) => void;
  onForget: () => void;
};

/** The chip at work: a sheet of gates for every tick, and light where a wire is high. */
export default function Gates({ ref, drawing, names, says, run, tick, story, playing, onAsk, onForget }: GatesProps) {
  const stageRef = useRef<StageHandle<GateScene>>(null);
  const sceneRef = useRef<GateScene | null>(null);
  const moment = useMemo(() => ({ run, tick, story, playing }), [run, tick, story, playing]);
  useEffect(() => {
    stageRef.current?.tell((scene) => {
      sceneRef.current = scene;
      scene.take(drawing === 'none' ? null : drawing);
    });
  }, [drawing]);
  useEffect(() => {
    stageRef.current?.tell((scene, still) => scene.show(moment, still));
  }, [drawing, moment]);
  useImperativeHandle(ref, () => ({ point: (nodes) => stageRef.current?.tell((scene) => scene.point(nodes)) }), []);

  const standing = () => {
    const parts = `${(names.length - 1).toLocaleString('en-US')} gates, inputs and bits`;
    if (!drawing) return names.length === 1 ? 'The gates stand here as soon as the text is a chip.' : names.length > SLOW && `Finding places for ${parts}.`;
    if (drawing === 'none') return `${parts} are too many to be drawn. The search goes on all the same.`;
    return !drawing.nodes.length && 'All of this is settled before the chip is built, so no gate is left.';
  };
  const nameOf = (dot: number) => {
    const at = sceneRef.current?.nodeAt(dot);
    return at && at.tick < run.history.length ? `${names[at.node]} is ${run.history[at.tick][at.node]} at tick ${at.tick + 1}` : undefined;
  };
  return (
    <StageView
      ref={stageRef}
      assemble={assembleGates}
      says={`${says} Enter goes from gate to gate and asks for its reasons.`}
      nameOf={nameOf}
      walk={(scene, dot, by) => scene.walk(dot, by)}
      onTap={(dot) => {
        const at = sceneRef.current?.nodeAt(dot);
        if (at) onAsk(at.node, at.tick);
        else onForget();
      }}
      empty={standing()}
      failing="This browser cannot draw the gates. The code, the waves and the proofs go on without them."
    />
  );
}
