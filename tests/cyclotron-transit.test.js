import test from "node:test";
import assert from "node:assert/strict";
import {
  gapMotion,
  HALF_ORBIT_SECONDS,
  sampleGap,
} from "../src/experiments/cyclotron/ideal-motion.js";
import {
  phaseSlip,
  sampleTrack,
  transitComparison,
} from "../src/experiments/cyclotron/transit.js";
import { squareWaveAt } from "../src/experiments/cyclotron/square-wave.js";
import { voltageWindow } from "../src/experiments/cyclotron/voltage-window.js";

const settings = {
  charge: 1.6e-19,
  mass: 1.67e-27,
  voltage: 50_000,
  field: 0.5,
  radius: 0.6,
  gapWidth: 0.035,
  phase: 0,
  periodRatio: 1,
};

test("理想过缝画面加速并连续接上两段圆弧", () => {
  const incoming = 0.13;
  const outgoing = 0.16;
  const width = 0.06;
  const gap = gapMotion(width, incoming, outgoing);
  const angularSpeed = Math.PI / HALF_ORBIT_SECONDS;
  assert.equal(sampleGap(gap, 0).speed, angularSpeed * incoming);
  assert.equal(sampleGap(gap, gap.duration).speed, angularSpeed * outgoing);
  assert.ok(Math.abs(sampleGap(gap, gap.duration).distance - width) < 1e-12);
  const midpoint = sampleGap(gap, gap.duration / 2);
  assert.ok(
    midpoint.speed > gap.initialSpeed && midpoint.speed < gap.finalSpeed,
  );
  assert.ok(midpoint.distance < width / 2);
  assert.equal(sampleGap(gapMotion(width, 0, outgoing), 0).speed, 0);
});

test("波形游标单调右移，到右沿后连续平移窗口", () => {
  let previous = 0;
  let previousStart = 0;
  for (let time = 0; time < 15; time += 0.025) {
    const { start, span } = voltageWindow(time, 15);
    const cursor = (time - start) / span;
    assert.ok(cursor >= previous - 1e-12);
    assert.ok(cursor <= 0.84 + 1e-12);
    assert.ok(start >= previousStart && start - previousStart < 0.02500001);
    previous = cursor;
    previousStart = start;
  }
  assert.ok(Math.abs(previous - 0.84) < 1e-12);
});

test("方波在换向边界立即采用新电压，支持释放相位和射频周期", () => {
  assert.deepEqual(squareWaveAt(0), { polarity: 1, nextFlip: 1 });
  assert.equal(squareWaveAt(0.9999).polarity, 1);
  assert.deepEqual(squareWaveAt(1), { polarity: -1, nextFlip: 2 });
  const shifted = squareWaveAt(0.65, 1.3, Math.PI / 2);
  assert.equal(shifted.polarity, -1);
  assert.ok(Math.abs(shifted.nextFlip - 1.95) < 1e-12);
});

test("默认有限过缝先累积相位差，第九次缝内换向并减速", () => {
  const { reference, actual } = transitComparison(settings);
  assert.equal(actual.entries[0].time, reference.entries[0].time);
  assert.equal(actual.entries[0].phase, 0);
  assert.ok(actual.entries[0].end > 0);
  assert.ok(
    Math.abs(actual.entries[0].gain - reference.entries[0].gain) < 1e-9,
  );
  assert.equal(reference.entries[1].time, 1);
  assert.ok(phaseSlip(1, actual.entries[1].time, 1) > 60);

  const slowing = actual.entries.find(({ gain }) => gain < -0.01);
  assert.equal(slowing.index, 9);
  assert.equal(slowing.flipped, true);
  const gap = actual.segments.find((segment) => segment.start === slowing.time);
  const [before, after] = gap.parts;
  assert.equal(before.end, 9);
  assert.equal(before.end, after.start);
  assert.equal(before.acceleration, -after.acceleration);
  const justBeforeFlip = sampleTrack(actual, 9 - 0.005);
  const atFlip = sampleTrack(actual, 9);
  const justAfterFlip = sampleTrack(actual, 9 + 0.005);
  assert.ok(atFlip.speed > justBeforeFlip.speed);
  assert.ok(atFlip.speed > justAfterFlip.speed);
  assert.ok(Math.abs(justBeforeFlip.speed - justAfterFlip.speed) < 1e-10);
});

test("改变释放相位能让有限粒子在第一次过缝折返", () => {
  const { reference, actual } = transitComparison({
    ...settings,
    phase: (175 * Math.PI) / 180,
  });
  assert.equal(reference.entries[0].reflected, false);
  assert.equal(actual.entries[0].flipped, true);
  assert.equal(actual.entries[0].reflected, true);
  assert.ok(
    Math.abs(
      sampleTrack(actual, actual.entries[0].end).x + settings.gapWidth / 2,
    ) < 1e-12,
  );
});

test("缝宽为零时两轨迹重合，宽缝可在观察窗口内无法穿越", () => {
  const zero = transitComparison({ ...settings, gapWidth: 0 });
  assert.deepEqual(zero.reference, zero.actual);
  const wide = transitComparison({ ...settings, field: 1, gapWidth: 0.12 });
  assert.equal(wide.actual.outcome, "trapped");
  assert.equal(wide.actual.segments.length, 1);
  assert.ok(wide.actual.time < wide.reference.time);
});
