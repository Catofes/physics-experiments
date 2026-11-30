import {
  canvasPoint,
  createCanvasAnimation,
} from "../magnetic-motion/canvas.js";

const R = 10; // cm
const L = 16;
const P = 18;
const W = 900;
const H = 820;
const S = { x: 450, y: 426 };
const TAU = 2 * Math.PI;
const TH1 = Math.asin((L - R) / R);
const TH2 = Math.PI - TH1;
const PEAK = Math.asin(L / (2 * R));

function w2p(x, y) {
  return [S.x + x * P, S.y - y * P];
}

function alphaOf(theta) {
  const height = L / R - Math.sin(theta);
  return height > 1 + 1e-9 ? null : Math.asin(Math.min(1, height));
}

function hitX(theta) {
  const angle = alphaOf(theta);
  return angle === null ? null : R * (Math.cos(theta) + Math.cos(angle));
}

export function mountParticleOrbit(canvas, options, reading) {
  const { ctx, invalidate, dispose } = createCanvasAnimation(
    canvas,
    W,
    H,
    update,
  );
  let theta = Math.PI / 2;
  let psiStart = theta + Math.PI;
  let psi = psiStart;
  let psiHit = alphaOf(theta) + TAU;
  let mode = "idle";
  let paused = false;
  let hitFlash = -Infinity;
  let heldPointer = null;
  const hits = new Set();
  let lo = Infinity;
  let hi = -Infinity;

  function center() {
    return [R * Math.cos(theta), R * Math.sin(theta)];
  }

  function positionAtSource(angle) {
    theta = angle;
    psiStart = theta + Math.PI;
    psi = psiStart;
    const intersection = alphaOf(theta);
    psiHit = intersection === null ? Infinity : intersection + TAU;
  }

  function setTheta(degrees) {
    positionAtSource((degrees * Math.PI) / 180);
    mode = "idle";
    hitFlash = -Infinity;
    invalidate();
  }

  function addHit(x) {
    hits.add(Number(x.toFixed(2)));
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
  }

  function clearHits() {
    hits.clear();
    lo = Infinity;
    hi = -Infinity;
    invalidate();
  }

  function update(now, dt) {
    if (!paused && mode === "fly") {
      psi += 1.6 * options.speed * dt;
      if (psi >= psiHit) {
        psi = psiHit;
        mode = "hit";
        hitFlash = now;
        addHit(hitX(theta));
      } else if (psiHit === Infinity && psi >= psiStart + TAU) {
        psi = psiStart;
        mode = "idle";
      }
    } else if (!paused && mode === "sweep") {
      const next = Math.min(
        TH2,
        theta + ((22 * Math.PI) / 180) * options.speed * dt,
      );
      if (theta < PEAK && next >= PEAK) addHit(hitX(PEAK));
      positionAtSource(next);
      addHit(hitX(theta));
      if (theta === TH2) mode = "idle";
    }

    draw(now);
    const [x, y] = center();
    const hit = hitX(theta);
    Object.assign(reading, {
      degrees: (theta * 180) / Math.PI,
      center: `(${x.toFixed(1)}, ${y.toFixed(1)}) cm`,
      top: `${(y + R).toFixed(1)} cm`,
      hit: hit === null ? "打不到" : "能打到",
      point: hit === null ? "—" : `${signed(hit)} cm`,
      range: hits.size
        ? `[${signed(lo)}, ${signed(hi)}] cm，长 ${(hi - lo).toFixed(1)} cm`
        : "—",
      active: mode === "fly" || mode === "sweep",
      paused,
    });
    return (reading.active && !paused) || now - hitFlash < 700;
  }

  function signed(value) {
    const rounded = Number(value.toFixed(1));
    return `${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}`;
  }

  function pointerDown(event) {
    if (heldPointer !== null || event.button !== 0) return;
    const [x, y] = canvasPoint(canvas, event, W, H);
    const [cx, cy] = w2p(...center());
    const hitSize = (18 * W) / canvas.getBoundingClientRect().width;
    if (Math.hypot(x - cx, y - cy) > hitSize) return;
    heldPointer = event.pointerId;
    canvas.setPointerCapture(heldPointer);
    setTheta((theta * 180) / Math.PI);
  }

  function pointerMove(event) {
    if (heldPointer !== event.pointerId) return;
    const [x, y] = canvasPoint(canvas, event, W, H);
    if (Math.hypot(x - S.x, y - S.y) < P / 2) return;
    const angle = (Math.atan2(S.y - y, x - S.x) * 180) / Math.PI;
    setTheta(angle < 0 ? angle + 360 : angle);
  }

  function releasePointer(event) {
    if (heldPointer === event.pointerId) heldPointer = null;
  }

  function pause() {
    if (mode !== "fly" && mode !== "sweep") return;
    paused = true;
    invalidate();
  }

  invalidate();

  return {
    invalidate,
    dispose,
    setTheta,
    clearHits,
    pause,
    pointerDown,
    pointerMove,
    releasePointer,
    fire() {
      positionAtSource(theta);
      hitFlash = -Infinity;
      paused = false;
      mode = "fly";
      invalidate();
    },
    sweep() {
      positionAtSource(TH1);
      addHit(hitX(TH1));
      hitFlash = -Infinity;
      paused = false;
      mode = "sweep";
      invalidate();
    },
    togglePause() {
      if (paused) {
        paused = false;
        invalidate();
      } else pause();
    },
  };

  // ---------- 绘制辅助 ----------
  function line(x1, y1, x2, y2, color, w, dash) {
    ctx.save();
    if (dash) ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = w || 1;
    ctx.beginPath();
    var a = w2p(x1, y1),
      b = w2p(x2, y2);
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    ctx.restore();
  }
  function circleW(cx, cy, r, color, w, dash) {
    ctx.save();
    if (dash) ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = w || 1.5;
    ctx.beginPath();
    var c = w2p(cx, cy);
    ctx.arc(c[0], c[1], r * P, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.restore();
  }
  function dotW(x, y, r, fill, stroke) {
    var p = w2p(x, y);
    ctx.beginPath();
    ctx.arc(p[0], p[1], r, 0, 2 * Math.PI);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  function text(str, x, y, color, size, align, bold) {
    var p = w2p(x, y);
    ctx.fillStyle = color || "#374151";
    ctx.font =
      (bold ? "bold " : "") +
      (size || 13) +
      'px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = align || "center";
    ctx.textBaseline = "middle";
    ctx.fillText(str, p[0], p[1]);
  }
  function arrow(x1, y1, x2, y2, color, w) {
    var a = w2p(x1, y1),
      b = w2p(x2, y2);
    var ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = w || 2;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(b[0], b[1]);
    ctx.lineTo(
      b[0] - 9 * Math.cos(ang - 0.42),
      b[1] - 9 * Math.sin(ang - 0.42),
    );
    ctx.lineTo(
      b[0] - 9 * Math.cos(ang + 0.42),
      b[1] - 9 * Math.sin(ang + 0.42),
    );
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ---------- 主绘制 ----------
  function draw(now) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    // 磁场 ×
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.4;
    for (var gx = -22; gx <= 22; gx += 4) {
      for (var gy = -22; gy <= 22; gy += 4) {
        var p = w2p(gx, gy);
        if (p[0] < 14 || p[0] > W - 14 || p[1] < 14 || p[1] > H - 14) continue;
        ctx.beginPath();
        ctx.moveTo(p[0] - 5, p[1] - 5);
        ctx.lineTo(p[0] + 5, p[1] + 5);
        ctx.moveTo(p[0] + 5, p[1] - 5);
        ctx.lineTo(p[0] - 5, p[1] + 5);
        ctx.stroke();
      }
    }
    text("B（垂直纸面向里）", -17, -9.5, "#94a3b8", 13, "left", true);

    // 圆心轨迹（虚线圆）
    if (options.locus) {
      circleW(0, 0, R, "#9ca3af", 1.5, [6, 5]);
      text("圆心轨迹", -8, -8, "#64748b", 17, "right");
    }

    // 边界圆
    if (options.bounds) {
      circleW(-8, 6, R, "#f59e0b", 1.8, [7, 5]);
      circleW(6, 8, R, "#f59e0b", 1.8, [7, 5]);
      dotW(-8, 6, 4, "#f59e0b");
      dotW(6, 8, 4, "#f59e0b");
      text("左边界圆心 (−8, 6)", -8, 4.4, "#d97706", 12);
      text("右边界圆心 (6, 8)", 6.3, 6.2, "#d97706", 12);
      dotW(-8, L, 5, null, "#f59e0b");
      dotW(12, L, 5, null, "#f59e0b");
      text("−8 cm", -8, L + 1.4, "#d97706", 12, "center", true);
      text("+12 cm", 12, L + 1.4, "#d97706", 12, "center", true);
    }

    // 答案区域
    if (options.answer) {
      var a1 = w2p(-8, L),
        a2 = w2p(12, L);
      ctx.save();
      ctx.fillStyle = "rgba(16,185,129,.35)";
      ctx.fillRect(a1[0], a1[1] - 5, a2[0] - a1[0], 10);
      // 尺寸线
      var yb = w2p(0, 18.6)[1];
      ctx.strokeStyle = "#059669";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(a1[0], yb);
      ctx.lineTo(a2[0], yb);
      ctx.moveTo(a1[0], yb - 6);
      ctx.lineTo(a1[0], yb + 6);
      ctx.moveTo(a2[0], yb - 6);
      ctx.lineTo(a2[0], yb + 6);
      ctx.stroke();
      arrow(-8, 18.6, -7.2, 18.6, "#059669", 1.5);
      arrow(12, 18.6, 11.2, 18.6, "#059669", 1.5);
      ctx.restore();
      text("命中区域长 20 cm", 2, 20.0, "#059669", 14, "center", true);
    }

    // 干板 ab
    line(-19, L, 19, L, "#111827", 4.5);
    text("a", -19.8, L + 1.2, "#111827", 14, "center", true);
    text("b", 19.8, L + 1.2, "#111827", 14, "center", true);
    text("感光干板 ab", 14.5, L + 2.6, "#111827", 12, "center");
    // S 的投影点
    dotW(0, L, 3, "#111827");
    text("O′（S 的投影）", 0, L + 2.6, "#6b7280", 11.5);

    // S → 干板 虚线与 l 标注
    line(0, 0, 0, L, "#e5484d", 1.5, [5, 4]);
    line(-13.5, 0, -13.5, L, "#6b7280", 1.2);
    arrow(-13.5, 0, -13.5, 1.2, "#6b7280", 1.2);
    arrow(-13.5, L, -13.5, L - 1.2, "#6b7280", 1.2);
    text("l = 16 cm", -13.5, 8, "#374151", 13, "right", true);

    // 源 S
    dotW(0, 0, 5.5, "#e5484d");
    text("S（α 放射源）", 0, -1.8, "#e5484d", 13, "center", true);

    // 当前轨迹圆
    var C = center();
    circleW(C[0], C[1], R, "#e5484d", 2.5);
    // 半径线 S–C
    line(C[0], C[1], 0, 0, "#e5484d", 1.4, [4, 4]);
    text(
      "r = 10 cm",
      C[0] / 2 + (C[0] >= 0 ? 1.1 : -1.1),
      C[1] / 2 + (C[1] >= 0 ? 0.9 : -0.9),
      "#e5484d",
      12,
      "center",
      true,
    );

    // 与干板的交点
    var a = alphaOf(theta);
    var hit = hitX(theta);
    if (a !== null) {
      var xA = C[0] + 10 * Math.cos(a),
        xB = C[0] - 10 * Math.cos(a);
      dotW(xB, L, 4.5, "#fff", "#e5484d"); // 另一交点（不会到达）
      dotW(xA, L, 4.5, "#fff", "#e5484d"); // 命中交点
    }

    // 累计命中点与范围
    if (hits.size) {
      var g1 = w2p(lo, L),
        g2 = w2p(hi, L);
      ctx.fillStyle = "rgba(16,185,129,.45)";
      ctx.fillRect(g1[0], g1[1] - 4, Math.max(4, g2[0] - g1[0]), 8);
      hits.forEach(function (x) {
        dotW(x, L, 2.6, "#f97316");
      });
    }

    // 当前命中点（放大 + 脉冲）
    if (hit !== null) {
      var pu = 6 + 2.2 * Math.sin(now / 80);
      var flashing = now - hitFlash < 700;
      dotW(hit, L, flashing ? pu + 3 : 6, flashing ? "#ef4444" : "#f59e0b");
      var sx = signed(hit);
      text(
        "命中点 x = " + sx + " cm",
        hit,
        L - 2.4,
        "#c2410c",
        13,
        hit > 6 ? "right" : hit < -6 ? "left" : "center",
        true,
      );
    }

    // 粒子与速度
    if (mode !== "sweep") {
      var px = C[0] + 10 * Math.cos(psi),
        py = C[1] + 10 * Math.sin(psi);
      dotW(px, py, 6, "#3b82f6");
      if (options.velocity) {
        var vx = -Math.sin(psi),
          vy = Math.cos(psi);
        arrow(px, py, px + 1.7 * vx, py + 1.7 * vy, "#3b82f6", 2.2);
        text("v", px + 2.1 * vx, py + 2.1 * vy, "#3b82f6", 14, "center", true);
      }
    }

    // 圆心手柄（可拖动）
    var cp = w2p(C[0], C[1]);
    ctx.beginPath();
    ctx.arc(cp[0], cp[1], 9, 0, 2 * Math.PI);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.strokeStyle = "#e5484d";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.strokeStyle = "#e5484d";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cp[0] - 4, cp[1]);
    ctx.lineTo(cp[0] + 4, cp[1]);
    ctx.moveTo(cp[0], cp[1] - 4);
    ctx.lineTo(cp[0], cp[1] + 4);
    ctx.stroke();
    text(
      "圆心（拖动我）",
      C[0],
      C[1] + (C[1] >= 0 ? 1.5 : -2.0),
      "#e5484d",
      12,
      "center",
      true,
    );
  }
}
