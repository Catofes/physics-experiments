export function voltageWindow(time, duration, halfPeriod = 1) {
  const span =
    Math.min(8, Math.max(2, Math.ceil(duration / halfPeriod))) * halfPeriod;
  // 先让游标向前移动，靠近右沿时才连续平移横轴。
  const start = Math.max(0, time - 0.84 * span);
  return { start, span, end: start + span };
}
