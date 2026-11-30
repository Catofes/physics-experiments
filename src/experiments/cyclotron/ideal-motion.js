export const HALF_ORBIT_SECONDS = 0.45;
const ANGULAR_SPEED = Math.PI / HALF_ORBIT_SECONDS;

export function gapMotion(width, incomingRadius, outgoingRadius) {
  const initialSpeed = ANGULAR_SPEED * incomingRadius;
  const finalSpeed = ANGULAR_SPEED * outgoingRadius;
  return {
    width,
    initialSpeed,
    finalSpeed,
    duration: (2 * width) / (initialSpeed + finalSpeed),
  };
}

export function sampleGap(gap, time) {
  const fraction = Math.min(1, Math.max(0, time / gap.duration));
  const speed =
    gap.initialSpeed + (gap.finalSpeed - gap.initialSpeed) * fraction;
  const distance = (gap.duration * fraction * (gap.initialSpeed + speed)) / 2;
  return { speed, distance: Math.min(gap.width, distance) };
}
