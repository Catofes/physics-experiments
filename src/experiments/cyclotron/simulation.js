import { createCanvasAnimation } from "../magnetic-motion/canvas.js";

const W = 940;
const H = 660;
const TAU = 2 * Math.PI;
const dHalf = 0.03; // 模型单位，D 型盒半径 = 1
const DEE = 0.06;
const GAP_DURATION = 0.15;
const ARC_DURATION = 0.45;
const SEGMENT_DURATION = GAP_DURATION + ARC_DURATION;
const EXIT_DURATION = 0.75;

export const PARTICLES = [
  { name: "质子", charge: 1.6e-19, mass: 1.67e-27 },
  { name: "氘核", charge: 1.6e-19, mass: 3.34e-27 },
  { name: "α 粒子", charge: 3.2e-19, mass: 6.64e-27 },
];

export const VIEWS = [
  { name: "斜视", yaw: -0.55, pitch: 0.52 },
  { name: "俯视", yaw: 0, pitch: 1.5 },
  { name: "侧视", yaw: 0, pitch: 0.12 },
];

function posAt(arc, phi) {
  return [arc.cx + arc.r * Math.cos(phi), arc.cy + arc.r * Math.sin(phi)];
}

function edgeAngle(arc) {
  // 两圆相交时，求轨迹沿逆时针首次穿过盒壁的角度。
  const centerDistance = Math.hypot(arc.cx, arc.cy);
  const cosAngle =
    (1 - centerDistance ** 2 - arc.r ** 2) / (2 * centerDistance * arc.r);
  if (cosAngle > 1) return null;
  const bearing = Math.atan2(arc.cy, arc.cx);
  const enter = bearing - Math.acos(Math.max(-1, cosAngle));
  const offset = (((enter - arc.phi0) % TAU) + TAU) % TAU;
  return offset <= Math.PI ? arc.phi0 + offset : null;
}

function derive({ particle, voltage, field, radius }) {
  const { charge, mass } = PARTICLES[particle];
  const qm = charge / mass;
  const v1 = Math.sqrt(2 * qm * voltage);
  const r1 = v1 / (qm * field);
  const T = TAU / (qm * field);
  const vm = qm * field * radius;
  const Ekm = (mass * vm ** 2) / 2;
  const nTot = Ekm / (charge * voltage);
  const tTot = (nTot * T) / 2;
  const orbits = [];
  let y = 0;
  for (let n = 1; ; n++) {
    const sign = n % 2 === 1 ? 1 : -1;
    const r = (r1 / radius) * Math.sqrt(n);
    const phi0 = (-sign * Math.PI) / 2;
    const arc = { cx: sign * dHalf, cy: y + sign * r, r, phi0 };
    const edge = edgeAngle(arc);
    orbits.push({ ...arc, phi1: edge ?? phi0 + Math.PI, y });
    if (edge !== null) break;
    y += sign * 2 * r;
  }
  const last = orbits.at(-1);
  const [x, exitY] = posAt(last, last.phi1);
  const halfTurns = orbits.length - 1 + (last.phi1 - last.phi0) / Math.PI;
  const endTime = halfTurns * ARC_DURATION + orbits.length * GAP_DURATION;
  return {
    v1,
    r1,
    T,
    vm,
    Ekm,
    nTot,
    tTot,
    orbits,
    halfTurns,
    endTime,
    exit: { x, y: exitY, dx: x, dy: exitY, t: 0 },
  };
}

function sci(value) {
  if (value === 0) return "0";
  const [mantissa, exponent] = value.toExponential(2).split("e");
  const superscripts = "⁰¹²³⁴⁵⁶⁷⁸⁹";
  const digits = String(Number(exponent)).split("");
  return `${mantissa}×10${digits.map((digit) => (digit === "-" ? "⁻" : superscripts[Number(digit)])).join("")}`;
}

function fmtR(radius) {
  return `${(radius * 100).toFixed(1)} cm`;
}

export function mountCyclotron(canvas, options, reading) {
  const { ctx, invalidate, dispose } = createCanvasAnimation(
    canvas,
    W,
    H,
    update,
  );
  let d = derive(options);
  let mode = "idle";
  let elapsed = 0;
  let n = 0;
  let tSeg = 0;
  let cross = null;
  let arc = null;
  let exitInfo = null;
  let paused = false;
  let heldPointer = null;
  let lastX = 0;
  let lastY = 0;

  function reset() {
    mode = "idle";
    elapsed = n = tSeg = 0;
    arc = cross = exitInfo = null;
    paused = false;
    invalidate();
  }

  function step(dt) {
    if (mode === "exit") {
      exitInfo.t += dt;
      if (exitInfo.t >= EXIT_DURATION) mode = "done";
      return;
    }

    elapsed = Math.min(d.endTime, elapsed + dt * options.speed);
    if (elapsed === d.endTime) {
      n = d.orbits.length;
      tSeg = d.halfTurns;
      exitInfo = { ...d.exit };
      mode = "exit";
      arc = cross = null;
      return;
    }

    const index = Math.floor(elapsed / SEGMENT_DURATION);
    const time = elapsed - index * SEGMENT_DURATION;
    const orbit = d.orbits[index];
    if (time < GAP_DURATION) {
      n = index;
      tSeg = index;
      const fraction = time / GAP_DURATION;
      cross = {
        dir: Math.sign(orbit.cx),
        x: orbit.cx * (2 * fraction - 1),
        y: orbit.y,
      };
      arc = null;
      mode = "cross";
    } else {
      n = index + 1;
      const fraction = (time - GAP_DURATION) / ARC_DURATION;
      tSeg = index + fraction;
      arc = { ...orbit, phi: orbit.phi0 + Math.PI * fraction };
      cross = null;
      mode = "orbit";
    }
  }

  function update(_now, dt) {
    const active = mode === "cross" || mode === "orbit" || mode === "exit";
    if (active && !paused) step(dt);
    if (options.spin && heldPointer === null) cam.yaw += 0.35 * dt;
    draw();

    const speed = d.v1 * Math.sqrt(n);
    const isActive = mode === "cross" || mode === "orbit" || mode === "exit";
    Object.assign(reading, {
      n,
      active: isActive,
      paused,
      position:
        mode === "done"
          ? "已引出"
          : mode === "exit"
            ? "出口"
            : mode === "cross"
              ? "窄缝"
              : arc
                ? arc.cx > 0
                  ? "D₂（右盒）"
                  : "D₁（左盒）"
                : "粒子源",
      speed: `${sci(speed)} m/s`,
      radius: n === 0 ? "—" : fmtR(d.r1 * Math.sqrt(n)),
      time: `${sci((tSeg * d.T) / 2)} s`,
      energy: `${((n * PARTICLES[options.particle].charge * options.voltage) / 1.602e-13).toFixed(2)} MeV`,
      firstSpeed: `${sci(d.v1)} m/s`,
      firstRadius: fmtR(d.r1),
      tenthSpeed: `${sci(d.v1 * Math.sqrt(10))} m/s`,
      tenthRadius: fmtR(d.r1 * Math.sqrt(10)),
      period: `${sci(d.T)} s`,
      frequency: `${(1 / (d.T * 1e6)).toFixed(2)} MHz`,
      limitSpeed: `${sci(d.vm)} m/s`,
      limitEnergy: `${sci(d.Ekm)} J（${(d.Ekm / 1.602e-13).toFixed(2)} MeV）`,
      estimateCount: d.nTot.toFixed(1),
      estimateTime: `${sci(d.tTot)} s`,
      exitCount: d.orbits.length,
      finished: mode === "done",
    });
    return (isActive && !paused) || options.spin;
  }

  function pause() {
    if (mode === "cross" || mode === "orbit" || mode === "exit") {
      paused = true;
      invalidate();
    }
  }

  function setView(index) {
    const { yaw, pitch } = VIEWS[index];
    Object.assign(cam, { yaw, pitch, zoom: 1 });
    invalidate();
  }

  function pointerDown(event) {
    if (heldPointer !== null || event.button !== 0) return;
    heldPointer = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(heldPointer);
  }

  function pointerMove(event) {
    if (heldPointer !== event.pointerId) return false;
    cam.yaw += (event.clientX - lastX) * 0.008;
    cam.pitch = Math.min(
      1.5,
      Math.max(0.1, cam.pitch + (event.clientY - lastY) * 0.008),
    );
    lastX = event.clientX;
    lastY = event.clientY;
    invalidate();
    return true;
  }

  function releasePointer(event) {
    if (heldPointer === event.pointerId) heldPointer = null;
  }

  function posNow() {
    return cross ? [cross.x, cross.y] : posAt(arc, arc.phi);
  }

  function velNow() {
    return cross ? [cross.dir, 0] : [-Math.sin(arc.phi), Math.cos(arc.phi)];
  }

  // ---------- 3D 相机 ----------
  var cam = { yaw: -0.55, pitch: 0.52, zoom: 1, cx: W / 2, cy: 280 };
  var SEff = 200;
  function calcCam() {
    var cp = Math.cos(cam.pitch),
      sp = Math.sin(cam.pitch);
    var ext = 0.62 * cp + 1.25 * sp + 0.22;
    var fit = Math.min(
      (cam.cy - 25) / ext,
      (545 - 12 - cam.cy) / ext,
      465 / 1.45,
    );
    SEff = Math.max(60, fit * cam.zoom);
  }
  function project(x, y, z) {
    var ca = Math.cos(cam.yaw),
      sa = Math.sin(cam.yaw);
    var x1 = x * ca - y * sa,
      y1 = x * sa + y * ca;
    var cp = Math.cos(cam.pitch),
      sp = Math.sin(cam.pitch);
    var depth = -y1 * cp + z * sp; // 越大越靠近相机
    var up = y1 * sp + z * cp;
    return { x: cam.cx + x1 * SEff, y: cam.cy - up * SEff, d: depth };
  }

  // ---------- 绘制辅助 ----------
  function text(str, x, y, color, size, align, bold) {
    ctx.font =
      (bold ? "bold " : "") +
      (size || 13) +
      'px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = align || "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(255,255,255,.9)";
    ctx.lineWidth = 3.5;
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color || "#374151";
    ctx.fillText(str, x, y);
  }
  function arrowS(x1, y1, x2, y2, color, w) {
    var ang = Math.atan2(y2 - y1, x2 - x1);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = w || 2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - 8 * Math.cos(ang - 0.42), y2 - 8 * Math.sin(ang - 0.42));
    ctx.lineTo(x2 - 8 * Math.cos(ang + 0.42), y2 - 8 * Math.sin(ang + 0.42));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  function poly(P, fill, stroke, lw) {
    if (!P.length) return;
    ctx.beginPath();
    ctx.moveTo(P[0].x, P[0].y);
    for (var i = 1; i < P.length; i++) ctx.lineTo(P[i].x, P[i].y);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw || 1;
      ctx.stroke();
    }
  }
  // 圆柱体（侧带 + 下底面 + 上顶面）
  function drawCyl(cx, cy, z0, z1, rad, colSide, colBot, colTop, stroke) {
    var c0 = project(cx, cy, z0),
      c1 = project(cx, cy, z1);
    var rx = rad * SEff,
      ry = rad * SEff * Math.max(0.02, Math.sin(cam.pitch));
    ctx.fillStyle = colSide;
    ctx.fillRect(c1.x - rx, c1.y, 2 * rx, c0.y - c1.y);
    ctx.fillStyle = colBot;
    ctx.beginPath();
    ctx.ellipse(c0.x, c0.y, rx, ry, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = colTop;
    ctx.beginPath();
    ctx.ellipse(c1.x, c1.y, rx, ry, 0, 0, 2 * Math.PI);
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(c0.x, c0.y, rx, ry, 0, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(c1.x, c1.y, rx, ry, 0, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(c0.x - rx, c0.y);
      ctx.lineTo(c1.x - rx, c1.y);
      ctx.moveTo(c0.x + rx, c0.y);
      ctx.lineTo(c1.x + rx, c1.y);
      ctx.stroke();
    }
  }
  function wire3(pts, color, w, dash) {
    ctx.save();
    if (dash) ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = w || 2;
    ctx.beginPath();
    pts.forEach(function (p, i) {
      var P = project(p[0], p[1], p[2]);
      if (i === 0) ctx.moveTo(P.x, P.y);
      else ctx.lineTo(P.x, P.y);
    });
    ctx.stroke();
    ctx.restore();
  }

  // D 型盒轮廓（中面 2D 点）
  function deeOutline(sideL) {
    var dd = Math.asin(dHalf),
      pts = [],
      a,
      s,
      e;
    if (sideL) {
      s = Math.PI / 2 + dd;
      e = (3 * Math.PI) / 2 - dd;
      for (a = s; a <= e + 1e-9; a += (e - s) / 28)
        pts.push([Math.cos(a), Math.sin(a)]);
    } else {
      s = Math.PI / 2 - dd;
      e = -(Math.PI / 2 - dd);
      for (a = s; a >= e - 1e-9; a -= (s - e) / 28)
        pts.push([Math.cos(a), Math.sin(a)]);
    }
    return pts;
  }

  // ---------- 主绘制 ----------
  function draw() {
    calcCam();
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, 520);
    ctx.clip();
    const leftPlus = cross ? cross.dir > 0 : mode === "idle" || n % 2 === 1;

    // 1. 下磁极（圆柱）
    drawCyl(
      0,
      0,
      -0.62,
      -0.22,
      1.25,
      "rgba(100,116,139,.30)",
      "rgba(71,85,105,.38)",
      "rgba(148,163,184,.34)",
      "rgba(51,65,85,.7)",
    );

    // 2. 两个 D 型盒（按深度先后）
    var dees = [
      { L: true, cd: project(-0.42, 0, 0).d },
      { L: false, cd: project(0.42, 0, 0).d },
    ];
    dees.sort(function (a, b) {
      return a.cd - b.cd;
    });
    dees.forEach(function (o) {
      drawDee(o.L, leftPlus);
    });

    // 3. 中面：R 标注、螺旋轨迹、E 场箭头
    wire3(
      [
        [0, 0, 0],
        [Math.cos(2.35), Math.sin(2.35), 0],
      ],
      "rgba(148,163,184,.9)",
      1.2,
      [5, 4],
    );
    var rm = project(Math.cos(2.35) / 2, Math.sin(2.35) / 2, 0);
    text("R", rm.x - 10, rm.y, "#475569", 13, "center", true);

    drawSpiral();

    // 缝隙电场箭头
    var gapHi = mode === "cross";
    [-0.35, 0, 0.35].forEach(function (yy) {
      var a1 = project(-dHalf + 0.004, yy, 0),
        a2 = project(dHalf - 0.004, yy, 0);
      if (leftPlus)
        arrowS(
          a1.x,
          a1.y,
          a2.x,
          a2.y,
          gapHi ? "#f59e0b" : "rgba(245,158,11,.4)",
          gapHi ? 2.6 : 1.5,
        );
      else
        arrowS(
          a2.x,
          a2.y,
          a1.x,
          a1.y,
          gapHi ? "#f59e0b" : "rgba(245,158,11,.4)",
          gapHi ? 2.6 : 1.5,
        );
    });

    // 电压符号
    [-0.55, 0, 0.55].forEach(function (sy) {
      var pl = project(-dHalf - 0.05, sy, 0.1),
        pr = project(dHalf + 0.05, sy, 0.1);
      text(
        leftPlus ? "+" : "−",
        pl.x,
        pl.y,
        leftPlus ? "#dc2626" : "#2563eb",
        14,
        "center",
        true,
      );
      text(
        leftPlus ? "−" : "+",
        pr.x,
        pr.y,
        leftPlus ? "#2563eb" : "#dc2626",
        14,
        "center",
        true,
      );
    });

    // 粒子 + 速度
    if (mode !== "idle" && mode !== "exit" && mode !== "done") {
      var pq = posNow(),
        ps = project(pq[0], pq[1], 0.02);
      var vv = velNow();
      var pe3 = project(pq[0] + 0.26 * vv[0], pq[1] + 0.26 * vv[1], 0.02);
      if (mode === "cross") {
        arrowS(ps.x, ps.y, pe3.x, pe3.y, "#f59e0b", 2.6);
        var lb = project(pq[0], pq[1], -0.18);
        text(
          "第 " + (n + 1) + " 次加速：qU → ½mv²",
          lb.x,
          lb.y,
          "#b45309",
          12.5,
          "center",
          true,
        );
      } else {
        arrowS(ps.x, ps.y, pe3.x, pe3.y, "#3b82f6", 2.4);
      }
      ctx.beginPath();
      ctx.arc(ps.x, ps.y, 6, 0, 2 * Math.PI);
      ctx.fillStyle = "#3b82f6";
      ctx.fill();
    }

    // 4. 引出装置端口（D 型盒边缘）
    if ((mode === "exit" || mode === "done") && exitInfo) {
      var thE = Math.atan2(exitInfo.y, exitInfo.x);
      var port = [
        project(Math.cos(thE - 0.055), Math.sin(thE - 0.055), DEE),
        project(Math.cos(thE + 0.055), Math.sin(thE + 0.055), DEE),
        project(Math.cos(thE + 0.055), Math.sin(thE + 0.055), -DEE),
        project(Math.cos(thE - 0.055), Math.sin(thE - 0.055), -DEE),
      ];
      poly(port, "rgba(251,191,36,.95)", "#d97706", 2);
      var plb = project(1.42 * Math.cos(thE), 1.42 * Math.sin(thE), 0.22);
      plb.x = Math.min(W - 15, Math.max(15, plb.x));
      plb.y = Math.min(516, Math.max(24, plb.y));
      text(
        "出口",
        Math.min(W - 36, Math.max(36, plb.x)),
        plb.y,
        "#b45309",
        17,
        "center",
        true,
      );
    }

    // 5. 上磁极（半透明，可透视内部）
    drawCyl(
      0,
      0,
      0.22,
      0.62,
      1.25,
      "rgba(100,116,139,.20)",
      "rgba(148,163,184,.22)",
      "rgba(203,213,225,.25)",
      "rgba(51,65,85,.5)",
    );

    // 6. B 场箭头（竖直，贯穿）
    [
      [0.55, 0.55],
      [-0.55, 0.55],
      [0.55, -0.55],
      [-0.55, -0.55],
      [0, 0.9],
      [0, -0.9],
    ].forEach(function (q) {
      wire3(
        [
          [q[0], q[1], 1.0],
          [q[0], q[1], -0.78],
        ],
        "rgba(16,145,94,.55)",
        1.6,
        [6, 4],
      );
      var b0 = project(q[0], q[1], -0.68),
        b1 = project(q[0], q[1], -0.88);
      arrowS(b0.x, b0.y, b1.x, b1.y, "rgba(5,150,105,.8)", 1.8);
    });
    var bl = project(0.55, 0.55, 1.12);
    text("磁场 B", bl.x + 8, bl.y, "#047857", 18, "left", true);

    // 7. 导线 + 高频电源（位于缝隙延长线后方，俯视图时显示在上方）
    var srcY0 = -0.8,
      srcY1 = -0.5,
      srcY = 1.35;
    wire3(
      [
        [-dHalf, 0.9, -DEE],
        [-dHalf, 1.25, -DEE],
        [-0.15, srcY, srcY1],
      ],
      "#475569",
      2,
    );
    wire3(
      [
        [dHalf, 0.9, -DEE],
        [dHalf, 1.25, -DEE],
        [0.15, srcY, srcY1],
      ],
      "#475569",
      2,
    );
    drawCyl(
      0,
      srcY,
      srcY0,
      srcY1,
      0.13,
      "rgba(100,116,139,.4)",
      "rgba(71,85,105,.45)",
      "rgba(148,163,184,.45)",
      "rgba(51,65,85,.7)",
    );
    var sc = project(0, srcY, (srcY0 + srcY1) / 2);
    text("~", sc.x, sc.y, "#111827", 16, "center", true);
    var slab = project(0, srcY, srcY0 - 0.18);
    slab.y = Math.max(24, slab.y);
    text("高频交变电源", slab.x, slab.y, "#334155", 17, "center", true);

    // 8. 粒子源
    var sP = project(-dHalf - 0.02, 0, 0);
    ctx.beginPath();
    ctx.arc(sP.x, sP.y, 4.5, 0, 2 * Math.PI);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 2;
    ctx.stroke();
    var sLb = project(-dHalf - 0.05, 0, -0.22);
    text("粒子源 S", sLb.x, sLb.y, "#111827", 16, "right", true);

    // 9. D 盒标签
    var d1 = project(-0.52, 0.62, 0.14),
      d2 = project(0.52, 0.62, 0.14);
    text("D₁", d1.x, d1.y, "#334155", 15, "center", true);
    text("D₂", d2.x, d2.y, "#334155", 15, "center", true);
    text("窄缝电场", W - 20, 22, "#b45309", 18, "right", true);

    // 10. 引出飞行（最外层）
    if (mode === "exit" || mode === "done") {
      var e = exitInfo;
      var frac = mode === "exit" ? Math.min(1, e.t / 0.7) : 1;
      var pa = project(e.x, e.y, 0.02);
      var pb = project(
        e.x + e.dx * frac * 0.42,
        e.y + e.dy * frac * 0.42,
        0.02,
      );
      arrowS(pa.x, pa.y, pb.x, pb.y, "#10b981", 3);
      if (mode === "exit" && e.t < 0.9) {
        ctx.save();
        ctx.globalAlpha = 1 - e.t / 0.9;
        ctx.strokeStyle = "#10b981";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(pa.x, pa.y, 6 + (e.t / 0.9) * 38, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.restore();
      }
      var pf = project(
        e.x + e.dx * frac * 0.42,
        e.y + e.dy * frac * 0.42,
        0.02,
      );
      ctx.beginPath();
      ctx.arc(pf.x, pf.y, 6, 0, 2 * Math.PI);
      ctx.fillStyle = "#3b82f6";
      ctx.fill();
    }

    ctx.restore();
    drawWave();
  }

  function drawDee(sideL, leftPlus) {
    var pts = deeOutline(sideL);
    var z0 = -DEE,
      z1 = DEE;
    var cxw = sideL ? -0.42 : 0.42;
    // 底面
    poly(
      pts.map(function (p) {
        return project(p[0], p[1], z0);
      }),
      "rgba(100,116,139,.28)",
      "rgba(71,85,105,.45)",
    );
    // 侧壁
    var walls = [];
    for (var i = 0; i < pts.length; i++) {
      var a1 = pts[i],
        a2 = pts[(i + 1) % pts.length];
      var isElectrode = i === pts.length - 1;
      var q = [
        project(a1[0], a1[1], z0),
        project(a2[0], a2[1], z0),
        project(a2[0], a2[1], z1),
        project(a1[0], a1[1], z1),
      ];
      walls.push({
        q: q,
        d: (q[0].d + q[1].d + q[2].d + q[3].d) / 4,
        e: isElectrode,
      });
    }
    var topD = project(cxw, 0, z1).d;
    walls.sort(function (a, b) {
      return a.d - b.d;
    });
    function drawWall(w) {
      var fill = w.e
        ? leftPlus
          ? "rgba(220,38,38,.55)"
          : "rgba(37,99,235,.55)"
        : "rgba(148,163,184,.42)";
      poly(w.q, fill, "rgba(71,85,105,.55)");
    }
    walls
      .filter(function (w) {
        return w.d < topD;
      })
      .forEach(drawWall);
    // 顶面
    poly(
      pts.map(function (p) {
        return project(p[0], p[1], z1);
      }),
      "rgba(148,163,184,.25)",
      "rgba(71,85,105,.55)",
    );
    walls
      .filter(function (w) {
        return w.d >= topD;
      })
      .forEach(drawWall);
  }

  function drawSpiral() {
    ctx.strokeStyle = "#e5484d";
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    var first = true;
    function addArc(a, phiEnd) {
      var N = 16;
      for (var k = 0; k <= N; k++) {
        var ph = a.phi0 + ((phiEnd - a.phi0) * k) / N;
        var P = project(
          a.cx + a.r * Math.cos(ph),
          a.cy + a.r * Math.sin(ph),
          0,
        );
        if (first) {
          ctx.moveTo(P.x, P.y);
          first = false;
        } else ctx.lineTo(P.x, P.y);
      }
    }
    const completed = arc ? n - 1 : n;
    for (let index = 0; index < completed; index++) {
      const orbit = d.orbits[index];
      addArc(orbit, orbit.phi1);
    }
    if (mode === "orbit" && arc) addArc(arc, arc.phi);
    ctx.stroke();
  }

  function drawWave() {
    const x0 = 62;
    const x1 = 900;
    const mid = 587;
    const amp = 23;
    const intervals = Math.min(Math.max(4, d.orbits.length), 10);
    const first = Math.max(
      0,
      Math.min(d.orbits.length - intervals, Math.floor(tSeg) - 4),
    );
    const width = (x1 - x0) / intervals;
    const xAt = (halfTurn) => x0 + (halfTurn - first) * width;

    ctx.strokeStyle = "#d5ddd8";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 520);
    ctx.lineTo(W, 520);
    ctx.moveTo(x0, mid);
    ctx.lineTo(x1, mid);
    ctx.stroke();
    text("缝隙电压（左盒相对右盒）", x0, 541, "#334155", 17, "left", true);
    text("+U", x0 - 12, mid - amp, "#dc2626", 16, "right");
    text("−U", x0 - 12, mid + amp, "#2563eb", 16, "right");

    for (let index = 0; index < intervals; index++) {
      const halfTurn = first + index;
      const high = halfTurn % 2 === 0;
      const y = mid + (high ? -amp : amp);
      const x = xAt(halfTurn);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, mid - amp - 7);
      ctx.lineTo(x, mid + amp + 7);
      ctx.stroke();
      ctx.strokeStyle = high ? "#dc2626" : "#2563eb";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      if (index > 0) {
        ctx.moveTo(x, 2 * mid - y);
        ctx.lineTo(x, y);
      } else {
        ctx.moveTo(x, y);
      }
      ctx.lineTo(x + width, y);
      ctx.stroke();
      text(String(halfTurn), x, 636, "#64748b", 15);
    }

    if (mode !== "idle") {
      const cursor = xAt(tSeg);
      ctx.strokeStyle = "#b45309";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cursor, mid - amp - 8);
      ctx.lineTo(cursor, mid + amp + 8);
      ctx.stroke();
    }
    text("时间（以 T/2 为单位）", x1, 636, "#475569", 15, "right");
  }

  reset();

  return {
    invalidate,
    dispose,
    reset,
    pause,
    setView,
    pointerDown,
    pointerMove,
    releasePointer,
    zoom(deltaY) {
      cam.zoom = Math.min(
        2.4,
        Math.max(0.5, cam.zoom * (deltaY < 0 ? 1.1 : 0.9)),
      );
      invalidate();
    },
    parametersChanged() {
      d = derive(options);
      reset();
    },
    play() {
      if (mode === "idle" || mode === "done") {
        reset();
        step(0);
      }
      paused = false;
      invalidate();
    },
    fastForward() {
      n = d.orbits.length;
      tSeg = d.halfTurns;
      arc = cross = null;
      exitInfo = { ...d.exit };
      mode = "done";
      paused = false;
      invalidate();
    },
  };
}
