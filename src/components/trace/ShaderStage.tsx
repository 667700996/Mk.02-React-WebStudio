import type { RefObject } from 'react';
import { EdgeTags } from '@/components/trace/Edges';
import Grip from '@/components/trace/Grip';
import type { Edging } from '@/components/trace/useEdges';
import type { Pulling } from '@/components/trace/useHand';
import type { Picture } from '@/components/trace/useQuestion';
import { placeIn } from '@/components/trace/onStage';
import type { StudioState } from '@/components/trace/useStudio';
import type { Zooming } from '@/components/trace/useZoom';
import { Seam } from '@/components/trace/ZoomPanel';
import { arrowOf } from '@/lib/keyboard';

const SAYS: Partial<Record<Picture, string>> = {
  drag: 'The picture, to be pulled at. Enter takes hold of it at the marked pixel. Then the arrow keys pull, and Escape lets go.',
  edges: 'The picture, with its edges. The arrow keys go from edge to edge.',
  zoom: 'The picture, in 32 bits on the left and in 48 on the right. The arrow keys move the pixel that is followed, Enter goes closer to it, and Escape back.',
};

type StageProps = {
  stageRef: RefObject<HTMLDivElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  picture: Picture;
  studio: StudioState;
  edges: Edging;
  hand: Pulling;
  zoom: Zooming;
  lineOf: (at: number) => number;
};

/** The picture, and what a pointer or a key does to it: that depends on which picture it is. */
export default function ShaderStage({ stageRef, canvasRef, picture, studio, edges, hand, zoom, lineOf }: StageProps) {
  const { finding, place, move } = studio;
  const { grasp, handRef } = hand;

  const click = (event: React.MouseEvent<HTMLElement>) => {
    const at = placeIn(event.currentTarget, event);
    if (picture === 'edges') void edges.pick(...at);
    else if (picture === 'zoom' && zoom.part) { if (!zoom.dragged.current) zoom.closer(...at); }
    else if (picture === 'drag') hand.tap(at);
    else move(...at);
  };
  const press = (event: React.KeyboardEvent) => {
    const { key } = event;
    if (picture === 'edges' && key === 'Escape') return edges.leave();
    if (picture === 'drag' && key === 'Escape') return handRef.current?.letGo();
    if (picture === 'drag' && key === 'Enter') return hand.takeAt(place.x, place.y);
    if (picture === 'zoom' && key === 'Enter') return zoom.closer(place.x, place.y);
    if (picture === 'zoom' && key === 'Escape') return zoom.back();
    const way = arrowOf(event, 10);
    if (!finding || !way) return;
    event.preventDefault();
    if (picture === 'edges') return edges.turnTo(way[0] - way[1] > 0 ? 1 : -1);
    if (grasp?.phase === 'held') return handRef.current?.nudge(...way);
    const [[x, y], [width, height]] = [finding.pixel, finding.size];
    move((x + 0.5 + way[0]) / width, (y + 0.5 + way[1]) / height);
  };

  return (
    <div
      ref={stageRef}
      className="trace__stage"
      role="application"
      data-zoom={picture === 'zoom' || undefined}
      data-grasp={picture === 'drag' ? (grasp?.phase ?? 'none') : undefined}
      aria-label={SAYS[picture] ?? 'The picture. The arrow keys move the pixel that is followed.'}
      tabIndex={0}
      onPointerDown={hand.press}
      onPointerUp={() => handRef.current?.release()}
      onPointerCancel={() => handRef.current?.release()}
      onPointerMove={(event) => {
        const at = placeIn(event.currentTarget, event);
        if (picture === 'drag') handRef.current?.move(...at);
        else studio.studioRef.current?.point(...at);
      }}
      onClick={click}
      onKeyDown={press}
    >
      <canvas ref={canvasRef} aria-hidden="true" />
      {picture === 'edges' && <EdgeTags {...edges} lineOf={lineOf} />}
      {picture === 'drag' && grasp && <Grip grasp={grasp} />}
      {picture === 'zoom' && zoom.part && <Seam split={zoom.split} />}
      <i className="shader__pixel" hidden={picture === 'edges' || (picture === 'drag' && grasp !== null)} style={{ left: `${place.x * 100}%`, top: `${(1 - place.y) * 100}%` }} />
    </div>
  );
}
