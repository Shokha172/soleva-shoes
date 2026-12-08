export interface ShoeSpec {
  num: string;
  colour: string;
  model: string;
  w: number;
  h: number;
  bbox: [number, number, number, number];
}

export function calcShoeAspect(shoe: Pick<ShoeSpec, 'w' | 'h' | 'bbox'>): number {
  const [x0, y0, x1, y1] = shoe.bbox;
  const bw = x1 - x0;
  const bh = y1 - y0;
  return (bw * shoe.w) / (bh * shoe.h);
}

export function calcFitGeometry(
  shoe: Pick<ShoeSpec, 'w' | 'h' | 'bbox'>,
  boxAr: number | null,
) {
  const [x0, y0, x1, y1] = shoe.bbox;
  const bw = x1 - x0;
  const bh = y1 - y0;
  const ar = calcShoeAspect(shoe);

  const img = {
    widthPct: 100 / bw,
    heightPct: 100 / bh,
    leftPct: (-x0 / bw) * 100,
    topPct: (-y0 / bh) * 100,
  };

  if (boxAr === null) {
    return { ar, img, box: { widthPct: 100, paddingTopPct: 100 / ar } };
  }

  if (ar >= boxAr) {
    const heightPct = (boxAr / ar) * 100;
    return {
      ar,
      img,
      box: { widthPct: 100, heightPct, leftPct: 0, topPct: 100 - heightPct },
    };
  }
  const widthPct = (ar / boxAr) * 100;
  return {
    ar,
    img,
    box: { widthPct, heightPct: 100, leftPct: (100 - widthPct) / 2, topPct: 0 },
  };
}

export function calcRailOffset(thumbCentre: number, viewWidth: number, trackWidth: number): number {
  const maxOffset = Math.max(0, trackWidth - viewWidth);
  return Math.max(0, Math.min(thumbCentre - viewWidth / 2, maxOffset));
}

export interface WheelState {
  hist: number[];
  armed: boolean;
  prevA: number;
  lastTime: number;
  lastDir: number;
  lastStepTime: number;
}

export function createWheelState(): WheelState {
  return {
    hist: [],
    armed: true,
    prevA: 0,
    lastTime: -Infinity,
    lastDir: 0,
    lastStepTime: -Infinity,
  };
}

export function processWheelEvent(
  state: WheelState,
  event: { deltaX: number; deltaY: number; deltaMode: number; now: number; innerHeight: number },
): { stepped: boolean; dir: number } {
  const mult = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? event.innerHeight : 1;
  const dy = event.deltaY * mult;
  const dx = event.deltaX * mult;
  const raw = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
  if (raw === 0) return { stepped: false, dir: 0 };

  const dir = raw > 0 ? 1 : -1;
  const a = Math.abs(raw);

  if (event.now - state.lastTime > 180 || dir !== state.lastDir) {
    state.hist = [];
    state.armed = true;
    state.prevA = 0;
  } else if (a < state.prevA * 0.97) {
    state.armed = true;
  }

  const avg = state.hist.length
    ? state.hist.reduce((acc, v) => acc + v, 0) / state.hist.length
    : 0;

  let stepped = false;
  if (state.armed && (state.hist.length === 0 || a > avg * 1.35 + 2)) {
    stepped = true;
    state.armed = false;
    state.lastStepTime = event.now;
  } else if (
    state.hist.length >= 2 &&
    a >= avg * 0.98 &&
    a >= 8 &&
    event.now - state.lastStepTime >= 1200
  ) {
    stepped = true;
    state.lastStepTime = event.now;
  }

  state.hist.push(a);
  if (state.hist.length > 4) state.hist.shift();
  state.prevA = a;
  state.lastTime = event.now;
  state.lastDir = dir;

  return { stepped, dir };
}
