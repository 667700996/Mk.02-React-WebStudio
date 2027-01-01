import { createThoughts } from '@/components/decide/thoughts';
import { createTurntable, type Scene } from '@/components/stage/turntable';
import type { News } from '@/decide/decide.worker';

/** Radians a second that the web turns by itself, so that its depth can be seen. */
const DRIFT = 0.055;
/** So many of the dots are sure to be in the picture. The few that are tied to nothing may lie outside. */
const SHOWN = 0.98;
/** How much larger than these the picture is, so that its light does not reach the edge, where it fades. */
const ROOM = 1.16;

export type WebScene = Scene & { take(news: News, still: boolean): void };

/** The web of a question on the turntable. */
export function assembleWeb(canvas: HTMLCanvasElement, onRestored: () => void): WebScene | null {
  const table = createTurntable(canvas, onRestored, { turned: (clock) => 0.5 + clock * DRIFT, haze: 0.9, blur: 5 });
  if (!table) return null;
  const { stage, view } = table;
  let light: ReturnType<typeof createThoughts> | null = null;
  let framed = false;

  function frame(places: Float32Array) {
    const far = Float32Array.from({ length: places.length / 3 }, (_, i) => Math.hypot(places[3 * i], places[3 * i + 1], places[3 * i + 2])).sort();
    const half = (ROOM * far[Math.floor(SHOWN * (far.length - 1))]) / Math.sqrt(3);
    view.fit({ min: [-half, -half, -half], max: [half, half, half] }, 0);
  }

  return {
    ...table,
    take(news, still) {
      if (news.kind === 'web') {
        stage.clear();
        light = createThoughts(stage, news, still);
        framed = false;
      }
      light?.take(news, table.clock());
      if (news.kind !== 'places' || !light || !news.places.length) return;
      frame(light.places);
      if (!framed || still) {
        view.settle();
        light.settle();
      }
      framed = true;
    },
    draw: (seconds, still) => table.draw(seconds, still, () => light?.step(seconds)),
    dotAt: (x, y) => (light ? table.dotAt(light.dots, x, y) : -1),
    placeOf: (dot) => (light && dot >= 0 ? table.placeOf(light.dots, dot) : null),
  };
}
