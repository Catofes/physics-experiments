export function squareWaveAt(time, halfPeriod = 1, phase = 0) {
  const offset = phase / Math.PI;
  // At a switching edge use the new polarity for the force and the graph.
  const halfCycle = Math.floor(time / halfPeriod + offset + 1e-12);
  return {
    polarity: halfCycle % 2 === 0 ? 1 : -1,
    nextFlip: (halfCycle + 1 - offset) * halfPeriod,
  };
}
