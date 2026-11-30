export const TAU = 2 * Math.PI;

export function orbitPosition(arc, angle) {
  return [arc.cx + arc.r * Math.cos(angle), arc.cy + arc.r * Math.sin(angle)];
}

export function edgeAngle(arc, boundary) {
  // 从圆弧的起点出发，求逆时针穿过圆形盒壁的第一个交点。
  const centerDistance = Math.hypot(arc.cx, arc.cy);
  if (centerDistance === 0 || centerDistance + arc.r < boundary) return null;
  const cosine =
    (boundary ** 2 - centerDistance ** 2 - arc.r ** 2) /
    (2 * centerDistance * arc.r);
  const bearing = Math.atan2(arc.cy, arc.cx);
  const crossing = bearing - Math.acos(Math.min(1, Math.max(-1, cosine)));
  const offset = (((crossing - arc.phi0) % TAU) + TAU) % TAU;
  return offset <= Math.PI ? arc.phi0 + offset : null;
}
