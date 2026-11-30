import { createCanvasAnimation } from "../magnetic-motion/canvas.js";

const W = 900;
const H = 640;
const R1 = 1; // 长度以左区半径为单位
const BASE = 1.5;
const DRIFT_PREVIEW_ARCS = 24;

function posOf(arc, phi) {
  return [arc.rho * Math.cos(phi), arc.cy + arc.rho * Math.sin(phi)];
}

export function mountTwoRegionOrbit(canvas, options, reading) {
  const { ctx, invalidate, dispose } = createCanvasAnimation(
    canvas,
    W,
    H,
    update,
  );
  const arcs = [];
  let k = 2;
  let returnCount = 1;
  let nL = 0;
  let nR = 0;
  let tU = 0;
  let yCur = 0;
  let cur;
  let mode = "idle";
  let paused = false;
  let camY = 0;
  let flashT = -Infinity;

  function startArc(side, y) {
    const isLeft = side === "L";
    const rho = isLeft ? R1 : k * R1;
    const phiStart = isLeft ? -Math.PI / 2 : Math.PI / 2;
    return {
      side,
      rho,
      cx: 0,
      cy: isLeft ? y + rho : y - rho,
      phi: phiStart,
      phiStart,
      phiEnd: phiStart - Math.PI,
    };
  }

  function reset() {
    arcs.length = 0;
    yCur = nL = nR = tU = camY = 0;
    flashT = -Infinity;
    cur = startArc("L", 0);
    mode = "idle";
    paused = false;
    invalidate();
  }

  function setRatio(value) {
    k = value;
    const n = 1 / (k - 1);
    const count = Math.round(n);
    returnCount = count >= 1 && Math.abs(n - count) < 1e-8 ? count : null;
    reset();
  }

  function step(now, dt) {
    let distance = BASE * options.speed * dt;
    while (mode === "run" && distance > 0) {
      const remaining = (cur.phi - cur.phiEnd) * cur.rho;
      const segment = Math.min(distance, remaining);
      tU += segment / (Math.PI * R1);
      distance -= segment;
      if (segment < remaining) {
        cur.phi -= segment / cur.rho;
        break;
      }

      yCur = cur.cy + cur.rho * Math.sin(cur.phiEnd);
      arcs.push({ ...cur, phi0: cur.phiStart, phi1: cur.phiEnd });
      if (cur.side === "L") nL++;
      else nR++;

      if (returnCount !== null && nL === returnCount + 1) {
        mode = "done";
        yCur = 0;
        tU = 2 * (returnCount + 1);
        flashT = now;
        cur = null;
      } else if (returnCount === null && nL + nR === DRIFT_PREVIEW_ARCS) {
        mode = "drift";
        cur = null;
      } else {
        cur = startArc(cur.side === "L" ? "R" : "L", yCur);
      }
    }
  }

  function message() {
    if (mode === "done")
      return `粒子回到 O 点，沿 +x 方向运动。用时 ${tU.toFixed(2)} πr₁/v。`;
    if (mode === "drift")
      return `演示在 ${DRIFT_PREVIEW_ARCS} 个半圆后停止。每对半圆净下降 ${(2 * (k - 1)).toFixed(2)} r₁，粒子无法回到 O。`;
    if (returnCount === null)
      return "1/(k−1) 不是正整数，粒子将沿 −y 方向漂移。";
    return `预计经过 ${returnCount + 1} 个左半圆和 ${returnCount} 个右半圆后回到 O。`;
  }

  function update(now, dt) {
    if (mode === "run" && !paused) step(now, dt);
    const [x, y] = cur ? posOf(cur, cur.phi) : [0, yCur];
    if (returnCount === null && mode === "run" && !paused) {
      camY += (y - camY) * Math.min(1, 4 * dt);
    } else if (mode === "drift") {
      camY = y;
    }
    draw(now);
    Object.assign(reading, {
      ratio: k,
      criterion:
        returnCount === null ? (1 / (k - 1)).toFixed(3) : String(returnCount),
      leftArcs: nL,
      rightArcs: nR,
      position: `(${(Math.abs(x) < 0.005 ? 0 : x).toFixed(2)}, ${(Math.abs(y) < 0.005 ? 0 : y).toFixed(2)}) r₁`,
      time: tU.toFixed(2),
      active: mode === "run",
      paused,
      message: message(),
    });
    return (mode === "run" && !paused) || now - flashT < 900;
  }

  function pause() {
    if (mode === "run") {
      paused = true;
      invalidate();
    }
  }

  // ---------- 坐标 ----------
  var Opx = { x: 0, y: 0 },
    S = 100;
  function calcView() {
    S = Math.min((0.9 * W) / (k + 3.1), 118);
    Opx.x = (W - (k - 1) * S) / 2;
    Opx.y = H / 2 + camY * S;
  }
  function w2p(x, y) {
    return [Opx.x + x * S, Opx.y - y * S];
  }

  // ---------- 绘制 ----------
  function strokeArcW(cx, cy, rho, phi0, phi1, color, w, dash) {
    var p = w2p(cx, cy);
    ctx.save();
    if (dash) ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(p[0], p[1], rho * S, -phi0, -phi1, false);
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
  function label(str, x, y, color, size, align, bold) {
    var p = w2p(x, y);
    ctx.fillStyle = color;
    ctx.font =
      (bold ? "bold " : "") +
      (size || 13) +
      'px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = align || "center";
    ctx.textBaseline = "middle";
    ctx.fillText(str, p[0], p[1]);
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
    ctx.lineTo(x2 - 9 * Math.cos(ang - 0.42), y2 - 9 * Math.sin(ang - 0.42));
    ctx.lineTo(x2 - 9 * Math.cos(ang + 0.42), y2 - 9 * Math.sin(ang + 0.42));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function draw(now) {
    calcView();
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, W, H);

    // 区域着色
    var x0px = w2p(0, 0)[0];
    ctx.fillStyle = "rgba(96,165,250,.07)";
    ctx.fillRect(0, 0, Math.max(0, x0px), H);
    ctx.fillStyle = "rgba(251,146,60,.07)";
    ctx.fillRect(Math.max(0, x0px), 0, W - Math.max(0, x0px), H);

    // 磁场叉号：左密右疏
    var yTop = camY + H / 2 / S,
      yBot = camY - H / 2 / S;
    function crosses(xmin, xmax, step, color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.3;
      for (var gx = xmin; gx <= xmax; gx += step) {
        for (var gy = Math.floor(yBot / step) * step; gy <= yTop; gy += step) {
          var p = w2p(gx, gy);
          if (p[0] < 10 || p[0] > W - 10 || p[1] < 10 || p[1] > H - 10)
            continue;
          ctx.beginPath();
          ctx.moveTo(p[0] - 4.5, p[1] - 4.5);
          ctx.lineTo(p[0] + 4.5, p[1] + 4.5);
          ctx.moveTo(p[0] + 4.5, p[1] - 4.5);
          ctx.lineTo(p[0] - 4.5, p[1] + 4.5);
          ctx.stroke();
        }
      }
    }
    crosses(-1.8, -0.15, 0.5, "#93b4d8");
    crosses(0.15, k + 0.8, 0.85, "#d8b093");
    // 区域标签
    ctx.font = 'bold 15px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillStyle = "#3b82f6";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("B₁（较强）", 18, 26);
    ctx.fillStyle = "#ea580c";
    ctx.textAlign = "right";
    ctx.fillText("B₂（较弱）", W - 18, 26);

    // 坐标轴
    var ax1 = w2p(-1.9, 0),
      ax2 = w2p(k + 1.0, 0);
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ax1[0], ax1[1]);
    ctx.lineTo(ax2[0], ax2[1]);
    ctx.stroke();
    arrowS(ax2[0] - 10, ax2[1], ax2[0], ax2[1], "#334155", 1.6);
    ctx.fillStyle = "#334155";
    ctx.font = 'bold 14px "PingFang SC",sans-serif';
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("x", ax2[0] + 4, ax2[1] - 10);
    var ay1 = w2p(0, camY - H / 2 / S + 0.3),
      ay2 = w2p(0, camY + H / 2 / S - 0.3);
    ctx.beginPath();
    ctx.moveTo(ay1[0], ay1[1]);
    ctx.lineTo(ay2[0], ay2[1]);
    ctx.stroke();
    arrowS(ay2[0], ay2[1] + 10, ay2[0], ay2[1], "#334155", 1.6);
    ctx.fillText("y", ay2[0] + 10, ay2[1] + 4);
    label(
      "y 轴（磁场分界）",
      -0.35,
      camY + (H * 0.39) / S,
      "#64748b",
      11.5,
      "right",
    );

    // 已完成半圆
    arcs.forEach(function (a) {
      strokeArcW(a.cx, a.cy, a.rho, a.phi0, a.phi1, "#e5484d", 2.6);
    });

    // 当前半圆
    if (cur) {
      if (options.guide) {
        var gp = w2p(cur.cx, cur.cy);
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(gp[0], gp[1], cur.rho * S, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.restore();
      }
      strokeArcW(
        cur.cx,
        cur.cy,
        cur.rho,
        cur.phiStart,
        cur.phi,
        "#e5484d",
        2.6,
      );
      var pp = posOf(cur, cur.phi);
      if (options.radius) {
        var cp = w2p(cur.cx, cur.cy);
        // 圆心十字
        ctx.strokeStyle = "#e5484d";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cp[0] - 6, cp[1]);
        ctx.lineTo(cp[0] + 6, cp[1]);
        ctx.moveTo(cp[0], cp[1] - 6);
        ctx.lineTo(cp[0], cp[1] + 6);
        ctx.stroke();
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = "#e5484d";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(cp[0], cp[1]);
        const [px, py] = w2p(...pp);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.restore();
        var mx = (cur.cx + pp[0]) / 2,
          my = (cur.cy + pp[1]) / 2;
        label(
          cur.side === "L" ? "r₁" : "r₂",
          mx,
          my,
          "#e5484d",
          14,
          "center",
          true,
        );
      }
      // 粒子与速度
      var ps = w2p(pp[0], pp[1]);
      var dirx = Math.sin(cur.phi),
        diry = -Math.cos(cur.phi); // 世界系速度方向
      arrowS(
        ps[0],
        ps[1],
        ps[0] + 30 * dirx,
        ps[1] - 30 * diry,
        "#3b82f6",
        2.4,
      );
      label(
        "v",
        pp[0] + (44 / S) * dirx,
        pp[1] + (44 / S) * diry,
        "#3b82f6",
        14,
        "center",
        true,
      );
      dotW(pp[0], pp[1], 6.5, "#3b82f6");
    }

    if (!cur) dotW(0, yCur, 6.5, "#3b82f6");

    // O 点
    dotW(0, 0, 4.5, "#111827");
    label("O", 0, -0.24, "#111827", 15, "center", true);
    // 命中闪光
    var dtf = now - flashT;
    if (dtf < 900) {
      var rr = 6 + (dtf / 900) * 46;
      ctx.save();
      ctx.globalAlpha = 1 - dtf / 900;
      ctx.strokeStyle = "#10b981";
      ctx.lineWidth = 3;
      var op = w2p(0, 0);
      ctx.beginPath();
      ctx.arc(op[0], op[1], rr, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = "#059669";
      ctx.font = 'bold 17px "PingFang SC",sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("✓ 回到 O 点！", Opx.x, Opx.y - 52);
    }

    // 左上角统计
    ctx.fillStyle = "#374151";
    ctx.font = '13px "PingFang SC",sans-serif';
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(
      "左半圆 ×" + nL + "　右半圆 ×" + nR + "　t = " + tU.toFixed(2) + " t₁",
      18,
      H - 22,
    );
    ctx.fillText("k = B₁/B₂ = " + k.toFixed(3), 18, H - 44);
  }

  reset();

  return {
    invalidate,
    dispose,
    setRatio,
    reset,
    pause,
    play() {
      if (mode === "done" || mode === "drift") reset();
      mode = "run";
      paused = false;
      invalidate();
    },
  };
}
