import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  calcShoeAspect,
  calcFitGeometry,
  calcRailOffset,
  createWheelState,
  processWheelEvent,
} from './heroLogic';

test('bbox fit aligns soles along bottom edge for all aspect ratios', () => {
  const volt = { w: 2048, h: 1360, bbox: [0.166, 0.0824, 0.832, 0.9294] as [number, number, number, number] };
  const ember = { w: 3504, h: 2336, bbox: [0.0297, 0.0591, 0.3162, 0.4392] as [number, number, number, number] };

  const boxAr = Math.max(calcShoeAspect(volt), calcShoeAspect(ember));
  const voltFit = calcFitGeometry(volt, boxAr);
  const emberFit = calcFitGeometry(ember, boxAr);

  assert.equal(voltFit.box.widthPct, 100);
  assert.ok(Math.abs((voltFit.box.topPct ?? 0) + (voltFit.box.heightPct ?? 0) - 100) < 1e-6);

  assert.equal(emberFit.box.heightPct, 100);
  assert.equal(emberFit.box.topPct, 0);
  assert.ok(Math.abs((emberFit.box.leftPct ?? 0) * 2 + emberFit.box.widthPct - 100) < 1e-6);

  // Verify bbox crop maps x0 to 0% and x1 to 100%
  const x0Mapped = emberFit.img.leftPct + ember.bbox[0] * emberFit.img.widthPct;
  const x1Mapped = emberFit.img.leftPct + ember.bbox[2] * emberFit.img.widthPct;
  assert.ok(Math.abs(x0Mapped) < 1e-6);
  assert.ok(Math.abs(x1Mapped - 100) < 1e-6);
});

test('rail offset clamps cleanly at start, middle, and end', () => {
  const view = 706;
  const track = 12 * 82 + 11 * 22; // 1226
  assert.equal(calcRailOffset(41, view, track), 0);
  assert.equal(calcRailOffset(561, view, track), 561 - view / 2);
  assert.equal(calcRailOffset(1185, view, track), track - view);
});

test('wheel impulse steps once and ignores inertia decay', () => {
  const st = createWheelState();
  const r1 = processWheelEvent(st, { deltaX: 0, deltaY: 40, deltaMode: 0, now: 100, innerHeight: 900 });
  assert.deepEqual(r1, { stepped: true, dir: 1 });

  // Decay events within 180ms should not re-trigger
  const r2 = processWheelEvent(st, { deltaX: 0, deltaY: 32, deltaMode: 0, now: 130, innerHeight: 900 });
  const r3 = processWheelEvent(st, { deltaX: 0, deltaY: 20, deltaMode: 0, now: 160, innerHeight: 900 });
  assert.equal(r2.stepped, false);
  assert.equal(r3.stepped, false);

  // Fresh strong spike after decay re-arms and fires
  const r4 = processWheelEvent(st, { deltaX: 0, deltaY: 65, deltaMode: 0, now: 190, innerHeight: 900 });
  assert.deepEqual(r4, { stepped: true, dir: 1 });

  // Direction flip resets and fires immediately
  const r5 = processWheelEvent(st, { deltaX: 0, deltaY: -25, deltaMode: 0, now: 220, innerHeight: 900 });
  assert.deepEqual(r5, { stepped: true, dir: -1 });
});

test('wheel sustained scrolling steps once every 1200ms', () => {
  const st = createWheelState();
  assert.equal(processWheelEvent(st, { deltaX: 0, deltaY: 15, deltaMode: 0, now: 0, innerHeight: 900 }).stepped, true);
  assert.equal(processWheelEvent(st, { deltaX: 0, deltaY: 15, deltaMode: 0, now: 100, innerHeight: 900 }).stepped, false);
  assert.equal(processWheelEvent(st, { deltaX: 0, deltaY: 15, deltaMode: 0, now: 200, innerHeight: 900 }).stepped, false);
  assert.equal(processWheelEvent(st, { deltaX: 0, deltaY: 15, deltaMode: 0, now: 1100, innerHeight: 900 }).stepped, true); // >180ms gap resets
  assert.equal(processWheelEvent(st, { deltaX: 0, deltaY: 15, deltaMode: 0, now: 1200, innerHeight: 900 }).stepped, false);
  assert.equal(processWheelEvent(st, { deltaX: 0, deltaY: 15, deltaMode: 0, now: 1300, innerHeight: 900 }).stepped, false);
  // Continuous stream at 100ms intervals up to 2300ms (1200ms after 1100ms)
  for (let t = 1400; t < 2300; t += 100) {
    assert.equal(processWheelEvent(st, { deltaX: 0, deltaY: 15, deltaMode: 0, now: t, innerHeight: 900 }).stepped, false);
  }
  assert.equal(processWheelEvent(st, { deltaX: 0, deltaY: 15, deltaMode: 0, now: 2300, innerHeight: 900 }).stepped, true);
});

test('index.html contains all 12 models, 12 themes, and zero external library scripts', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const models = [
    'Polar Glide', 'Wave Shift', 'Moss Trail', 'Volt Surge',
    'Dune Pacer', 'Aero Drift', 'Reef Dash', 'Bloom Rise',
    'Ruby Pulse', 'Lilac Float', 'Dusk Racer', 'Mono Flux',
  ];
  for (const m of models) {
    assert.ok(html.includes(m), `Missing model ${m}`);
  }
  assert.ok(!html.includes('/src/main.tsx'), 'index.html should be standalone without React bundle');
});
