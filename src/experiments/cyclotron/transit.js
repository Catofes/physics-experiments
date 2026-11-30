import { edgeAngle, orbitPosition } from "./orbit.js";
import { squareWaveAt } from "./square-wave.js";

const MAX_GAPS = 24;
const ELECTRON_VOLT = 1.602176634e-19;

function constantFieldState(piece, time) {
  const dt = Math.min(piece.end, Math.max(piece.start, time)) - piece.start;
  return {
    x: piece.x + dt * (piece.vx + (piece.acceleration * dt) / 2),
    vx: piece.vx + piece.acceleration * dt,
  };
}

function boundaryTime(x, vx, acceleration, edge, side) {
  const distance = side * edge - x;
  if (distance === 0 && vx === 0 && side * acceleration > 0) return 0;
  const speedSquared = vx ** 2 + 2 * acceleration * distance;
  if (speedSquared <= 0) return Infinity;
  // Select the root with velocity pointing out of the gap.
  const outward = side * Math.sqrt(speedSquared);
  const time =
    vx * outward >= 0
      ? (2 * distance) / (vx + outward)
      : (outward - vx) / acceleration;
  return time >= 0 ? time : Infinity;
}

function crossGap(state, width, strength, halfPeriod, phase) {
  const start = state.time;
  const deadline = start + 4 * halfPeriod;
  const parts = [];
  const edge = width / 2;
  let { x, vx, time } = state;
  while (time < deadline) {
    const wave = squareWaveAt(time, halfPeriod, phase);
    const acceleration = (strength * wave.polarity) / width;
    const next = Math.min(deadline, wave.nextFlip);
    const left = boundaryTime(x, vx, acceleration, edge, -1);
    const right = boundaryTime(x, vx, acceleration, edge, 1);
    const hit = Math.min(left, right);
    const crossed = hit <= next - time;
    const end = crossed ? time + hit : next;
    const piece = { x, vx, acceleration, start: time, end };
    parts.push(piece);
    ({ x, vx } = constantFieldState(piece, end));
    time = end;
    if (crossed) {
      const exitSide = left < right ? -1 : 1;
      return {
        gap: { kind: "gap", start, end: time, y: state.y, parts },
        time,
        x: exitSide * edge,
        vx,
        exitSide,
      };
    }
  }
  return { gap: { kind: "gap", start, end: time, y: state.y, parts }, time };
}

function trajectory(
  { charge, mass, voltage, field, radius, gapWidth, phase, periodRatio },
  finite,
) {
  const halfTime = (Math.PI * mass) / (charge * field);
  const strength = ((charge * voltage) / mass) * halfTime ** 2;
  const toKeV = mass / (2 * halfTime ** 2 * ELECTRON_VOLT * 1000);
  const start = { x: -gapWidth / 2, y: 0, speed: 0 };
  const segments = [];
  const entries = [];
  let time = 0;
  let x = start.x;
  let y = 0;
  let direction = 1;
  let vx = 0;
  let outcome = "limit";

  for (let index = 1; index <= MAX_GAPS; index++) {
    const halfCycles =
      time / periodRatio + phase / Math.PI + (direction < 0 ? 1 : 0);
    const wrappedPhase = halfCycles - 2 * Math.floor((halfCycles + 1) / 2);
    const entry = {
      time,
      index,
      phase: Math.abs(wrappedPhase) < 1e-12 ? 0 : wrappedPhase * 180,
      energyBefore: toKeV * vx ** 2,
    };
    entries.push(entry);

    let exitSide;
    if (finite) {
      const crossing = crossGap(
        { x, y, vx, time },
        gapWidth,
        strength,
        periodRatio,
        phase,
      );
      segments.push(crossing.gap);
      entry.flipped = crossing.gap.parts.length > 1;
      time = crossing.time;
      if (crossing.exitSide === undefined || Math.abs(crossing.vx) < 1e-7) {
        outcome = "trapped";
        break;
      }
      ({ x, vx, exitSide } = crossing);
    } else {
      const { polarity } = squareWaveAt(time, periodRatio, phase);
      const outgoingSpeedSquared =
        vx ** 2 + 2 * strength * direction * polarity;
      if (outgoingSpeedSquared <= 0 && vx === 0) {
        outcome = "trapped";
        break;
      }
      exitSide = outgoingSpeedSquared > 0 ? direction : -direction;
      vx =
        exitSide *
        (outgoingSpeedSquared > 0
          ? Math.sqrt(outgoingSpeedSquared)
          : Math.abs(vx));
      x = (exitSide * gapWidth) / 2;
    }

    entry.end = time;
    entry.gain = toKeV * vx ** 2 - entry.energyBefore;
    entry.reflected = exitSide !== direction;
    const r = Math.abs(vx) / Math.PI;
    const phi0 = (-exitSide * Math.PI) / 2;
    const arc = {
      kind: "arc",
      cx: x,
      cy: y + exitSide * r,
      r,
      phi0,
      start: time,
    };
    const edge = edgeAngle(arc, radius);
    arc.phi1 = edge ?? phi0 + Math.PI;
    arc.end = time + (arc.phi1 - phi0) / Math.PI;
    arc.speed = Math.abs(vx);
    segments.push(arc);
    time = arc.end;
    [, y] = orbitPosition(arc, arc.phi1);
    if (edge !== null) {
      outcome = "exit";
      break;
    }
    direction = -exitSide;
    vx = direction * Math.abs(vx);
  }

  return { start, segments, entries, time, outcome, toKeV };
}

export function transitComparison(config) {
  const reference = trajectory(config, false);
  const actual = config.gapWidth === 0 ? reference : trajectory(config, true);
  return {
    reference,
    actual,
    end: Math.max(reference.time, actual.time),
    halfTime: (Math.PI * config.mass) / (config.charge * config.field),
  };
}

export function pointOnSegment(segment, time) {
  if (segment.kind === "gap") {
    const part =
      segment.parts.find(({ end }) => time <= end) ?? segment.parts.at(-1);
    const { x, vx } = constantFieldState(part, time);
    return { x, y: segment.y, speed: Math.abs(vx) };
  }
  const elapsed =
    Math.min(segment.end, Math.max(segment.start, time)) - segment.start;
  const [x, y] = orbitPosition(segment, segment.phi0 + Math.PI * elapsed);
  return { x, y, speed: segment.speed };
}

export function sampleTrack(track, time) {
  const segment =
    track.segments.find(({ end }) => time < end) ?? track.segments.at(-1);
  return segment ? pointOnSegment(segment, time) : track.start;
}

export function phaseSlip(referenceTime, actualTime, periodRatio) {
  return (180 * (actualTime - referenceTime)) / periodRatio;
}
