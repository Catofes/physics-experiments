export function createCanvasAnimation(canvas, width, height, update) {
  const ctx = canvas.getContext("2d");
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);

  let frame = null;
  let previous = null;

  function render(now) {
    frame = null;
    const dt = previous === null ? 0 : Math.min(0.05, (now - previous) / 1000);
    previous = now;
    if (update(now, dt)) invalidate();
    else previous = null;
  }

  function invalidate() {
    if (frame === null) frame = requestAnimationFrame(render);
  }

  function dispose() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  }

  return { ctx, invalidate, dispose };
}

export function canvasPoint(canvas, event, width, height) {
  const bounds = canvas.getBoundingClientRect();
  return [
    ((event.clientX - bounds.left) * width) / bounds.width,
    ((event.clientY - bounds.top) * height) / bounds.height,
  ];
}
