<script setup>
import { computed, onUnmounted, ref, watch } from "vue";
import MathFormula from "../../components/MathFormula.vue";
import RangeControl from "../../components/RangeControl.vue";
import CyclotronParameters from "./CyclotronParameters.vue";
import VoltagePlot from "./VoltagePlot.vue";
import { PARTICLES } from "./simulation.js";
import { squareWaveAt } from "./square-wave.js";
import {
  phaseSlip,
  pointOnSegment,
  sampleTrack,
  transitComparison,
} from "./transit.js";

const props = defineProps({ options: { type: Object, required: true } });
const emit = defineEmits(["change"]);
const PLAYBACK_RATE = 1.35;
const gap = ref(3.5);
const releasePhase = ref(0);
const periodRatio = ref(1);
const time = ref(0);
const running = ref(false);
const released = ref(false);
let frame;
let previous;
const phase = computed(() => (releasePhase.value * Math.PI) / 180);

const comparison = computed(() =>
  transitComparison({
    ...PARTICLES[props.options.particle],
    voltage: props.options.voltage,
    field: props.options.field,
    radius: props.options.radius,
    gapWidth: gap.value / 100,
    phase: phase.value,
    periodRatio: periodRatio.value,
  }),
);

watch(comparison, reset);
onUnmounted(pause);
defineExpose({ pause });

function pause() {
  if (frame !== undefined) cancelAnimationFrame(frame);
  previous = frame = undefined;
  running.value = false;
}

function reset() {
  pause();
  time.value = 0;
  released.value = false;
}

function tick(now) {
  if (previous !== undefined)
    time.value = Math.min(
      comparison.value.end,
      time.value + Math.min(0.05, (now - previous) / 1000) * PLAYBACK_RATE,
    );
  previous = now;
  if (time.value >= comparison.value.end) pause();
  else frame = requestAnimationFrame(tick);
}

function play() {
  if (time.value >= comparison.value.end) reset();
  released.value = running.value = true;
  frame = requestAnimationFrame(tick);
}

function seek(target) {
  pause();
  released.value = true;
  time.value = Math.min(comparison.value.end, target);
}

const reference = computed(() => comparison.value.reference);
const actual = computed(() => comparison.value.actual);
const slowing = computed(() =>
  actual.value.entries.find(({ gain }) => gain < -0.01),
);
const upcoming = computed(() =>
  released.value
    ? actual.value.entries.find((entry) => entry.time > time.value + 1e-7)
    : actual.value.entries[0],
);

const toNs = (normalized) => normalized * comparison.value.halfTime * 1e9;
const timeNs = computed(() => toNs(time.value));
const actualEntry = computed(() =>
  released.value
    ? actual.value.entries.findLast((entry) => entry.time <= time.value)
    : null,
);
const referenceEntry = computed(() =>
  actualEntry.value
    ? reference.value.entries[actualEntry.value.index - 1]
    : null,
);
const latestGain = computed(() =>
  released.value
    ? actual.value.entries.findLast((entry) => entry.end <= time.value)
    : null,
);
const delay = computed(() =>
  referenceEntry.value
    ? actualEntry.value.time - referenceEntry.value.time
    : null,
);
const slip = computed(() =>
  referenceEntry.value
    ? phaseSlip(
        referenceEntry.value.time,
        actualEntry.value.time,
        periodRatio.value,
      )
    : null,
);

const fieldColor = computed(
  () => squareWaveAt(time.value, periodRatio.value, phase.value).polarity > 0,
);
const frameSize = 220;
const scale = computed(() => frameSize / props.options.radius);
const halfGapOnScreen = computed(() => (gap.value * scale.value) / 200);
const px = (x) => 300 + x * scale.value;
const py = (y) => 240 - y * scale.value;
const diagramTracks = computed(() => [
  drawTrack(reference.value, "reference"),
  drawTrack(actual.value, "actual"),
]);

function drawTrack(track, name) {
  const sample = released.value ? sampleTrack(track, time.value) : track.start;
  let path = "";
  if (released.value) {
    for (const segment of track.segments) {
      if (segment.start >= time.value) break;
      const end = Math.min(segment.end, time.value);
      const startPoint = pointOnSegment(segment, segment.start);
      const endPoint = pointOnSegment(segment, end);
      path += `M${px(startPoint.x)} ${py(startPoint.y)}`;
      if (segment.kind === "arc") {
        const radius = segment.r * scale.value;
        path += `A${radius} ${radius} 0 0 0 ${px(endPoint.x)} ${py(endPoint.y)}`;
      } else {
        for (let part = 1; part <= 10; part++) {
          const point = pointOnSegment(
            segment,
            segment.start + ((end - segment.start) * part) / 10,
          );
          path += `L${px(point.x)} ${py(point.y)}`;
        }
      }
    }
  }
  return {
    name,
    path,
    x: px(sample.x),
    y: py(sample.y),
    energy: track.toKeV * sample.speed ** 2,
  };
}

const outcome = {
  exit: "到达盒边缘",
  trapped: "在观察时限内未通过窄缝",
  limit: "已演示 24 次进缝",
};
</script>

<template>
  <main class="magnetic-motion">
    <figure class="magnetic-motion-stage">
      <div class="transit-legend">
        <span class="reference">瞬时过缝</span>
        <span class="actual">有限过缝</span>
        <span><MathFormula tex="t" /> = {{ timeNs.toFixed(1) }} ns</span>
        <span v-if="slip !== null">
          进缝相位差 <MathFormula tex="\Delta\phi=" />{{ slip.toFixed(1) }}°
        </span>
      </div>
      <svg
        class="transit-diagram"
        viewBox="0 0 600 480"
        role="img"
        aria-label="俯视比较瞬时过缝和有限过缝的两条粒子轨迹"
      >
        <defs>
          <clipPath id="transit-dees">
            <circle cx="300" cy="240" :r="frameSize" />
          </clipPath>
        </defs>
        <circle cx="300" cy="240" :r="frameSize" class="dee-boundary" />
        <g clip-path="url(#transit-dees)">
          <rect
            :x="300 - halfGapOnScreen"
            y="20"
            :width="halfGapOnScreen * 2"
            height="440"
            fill="#ffedc9"
          />
          <path
            :d="`M${300 - halfGapOnScreen} 20V460 M${300 + halfGapOnScreen} 20V460`"
            class="dee-edges"
          />
        </g>
        <path
          v-for="track in diagramTracks"
          :key="track.name"
          class="transit-track"
          :class="track.name"
          :d="track.path"
        />
        <circle
          v-for="track in diagramTracks"
          :key="track.name"
          class="particle"
          :class="track.name"
          :cx="track.x"
          :cy="track.y"
          :r="track.name === 'reference' ? 8 : 5"
        />
        <text x="172" y="83" text-anchor="middle">
          D₁ {{ fieldColor ? "+" : "−" }}
        </text>
        <text x="428" y="83" text-anchor="middle">
          D₂ {{ fieldColor ? "−" : "+" }}
        </text>
      </svg>
      <VoltagePlot
        :time="time"
        :duration="comparison.end"
        :half-period="periodRatio"
        :phase="phase"
        show-entries
        :reference="released ? reference.entries : []"
        :actual="released ? actual.entries : []"
      />
      <div class="magnetic-motion-stage-actions transit-playback">
        <div class="magnetic-motion-buttons">
          <button v-if="running" class="lab-button primary" @click="pause">
            暂停
          </button>
          <button v-else class="lab-button primary" @click="play">
            {{ !released || time >= comparison.end ? "同时释放" : "继续" }}
          </button>
          <button
            class="lab-button"
            :disabled="!upcoming"
            @click="seek(upcoming?.time ?? 0)"
          >
            下一次进缝
          </button>
          <button
            class="lab-button"
            :disabled="!slowing"
            @click="seek(slowing?.end ?? 0)"
          >
            首次减速
          </button>
          <button class="lab-button" @click="reset">重置</button>
        </div>
        <label class="magnetic-motion-slider">
          <span
            >时间轴 <strong>{{ timeNs.toFixed(1) }} ns</strong></span
          >
          <input
            type="range"
            aria-label="对照时间"
            min="0"
            :max="comparison.end"
            step="any"
            :value="time"
            @input="seek($event.target.valueAsNumber)"
          />
        </label>
      </div>
    </figure>

    <div class="magnetic-motion-panel">
      <section class="magnetic-motion-card transit-readings">
        <h2>进缝对照</h2>
        <dl class="magnetic-motion-reading">
          <dt>对照的进缝次数</dt>
          <dd>{{ actualEntry?.index ?? "—" }}</dd>
          <dt>瞬时模型进缝</dt>
          <dd>
            {{
              referenceEntry
                ? `${toNs(referenceEntry.time).toFixed(1)} ns · ${referenceEntry.phase.toFixed(1)}°`
                : "—"
            }}
          </dd>
          <dt>有限模型进缝</dt>
          <dd>
            {{
              actualEntry
                ? `${toNs(actualEntry.time).toFixed(1)} ns · ${actualEntry.phase.toFixed(1)}°`
                : "—"
            }}
          </dd>
          <dt>进缝时间差</dt>
          <dd data-testid="transit-delay">
            {{ delay === null ? "—" : `${toNs(delay).toFixed(2)} ns` }}
          </dd>
          <dt>累计射频相位差</dt>
          <dd data-testid="transit-phase-slip">
            {{ slip === null ? "—" : `${slip.toFixed(1)}°` }}
          </dd>
          <dt>同一时刻动能</dt>
          <dd class="energy-comparison">
            <span>瞬时 {{ diagramTracks[0].energy.toFixed(1) }} keV</span
            ><span>有限 {{ diagramTracks[1].energy.toFixed(1) }} keV</span>
          </dd>
          <dt>有限模型最近过缝</dt>
          <dd v-if="latestGain" data-testid="transit-gain">
            第 {{ latestGain.index }} 次，{{
              latestGain.reflected
                ? "折返"
                : latestGain.gain < -0.01
                  ? "减速"
                  : latestGain.gain > 0.01
                    ? "加速"
                    : "通过"
            }}
            （{{ latestGain.gain.toFixed(1) }} keV）
            <span v-if="latestGain.flipped">，缝内电压翻转</span>
          </dd>
          <dd v-else>—</dd>
        </dl>
        <p
          v-if="released && time >= comparison.end"
          class="magnetic-motion-result"
          role="status"
        >
          瞬时模型：{{ outcome[reference.outcome] }}。有限过缝：{{
            outcome[actual.outcome]
          }}。
        </p>
      </section>

      <section class="magnetic-motion-card">
        <h2>过缝参数</h2>
        <div class="transit-parameters">
          <RangeControl
            v-model="gap"
            label="缝隙宽度"
            unit="cm"
            :min="0"
            :max="12"
            :step="0.5"
            :digits="1"
          />
          <RangeControl
            v-model="releasePhase"
            label="释放相位"
            unit="°"
            :min="0"
            :max="175"
            :step="5"
          />
          <RangeControl
            v-model="periodRatio"
            label="射频周期比"
            :min="0.9"
            :max="1.3"
            :step="0.01"
            :digits="2"
          />
        </div>
        <p>
          <MathFormula tex="0^\circ" />
          对应方波刚切到正电压，释放相位越大，越接近下一次翻转。周期比
          <MathFormula tex="T_{\mathrm{RF}}/T_{\mathrm c}=1" />
          对应瞬时过缝的同步条件。
        </p>
        <details>
          <summary>粒子与装置参数</summary>
          <CyclotronParameters
            :options="options"
            rf
            @change="(key, value) => emit('change', key, value)"
          />
        </details>
      </section>

      <section class="magnetic-motion-card">
        <h2>相位差如何累积</h2>
        <p>
          两粒子从同一时刻、同一相位释放。盒内只考虑磁场，缝内只考虑沿水平方向的均匀交变电场，采用非相对论近似。
          <MathFormula tex="g" /> 是缝宽，<MathFormula tex="U_0" />
          是电压幅值，<MathFormula tex="\phi_0" /> 是释放相位。
        </p>
        <div class="magnetic-motion-equation">
          <MathFormula
            display
            tex="T_{\mathrm c}=\frac{2\pi m}{qB},\qquad \omega_{\mathrm{RF}}=\frac{2\pi}{T_{\mathrm{RF}}}"
          />
        </div>
        <p>缝隙电压是方波，每半个射频周期换向一次。</p>
        <div class="magnetic-motion-equation">
          <MathFormula
            display
            tex="k(t)=\left\lfloor\frac{2t}{T_{\mathrm{RF}}}+\frac{\phi_0}{\pi}\right\rfloor"
          />
        </div>
        <div class="magnetic-motion-equation">
          <MathFormula display tex="U(t)=(-1)^{k(t)}U_0" />
        </div>
        <p>
          瞬时模型用进缝那一刻的电压计算穿过窄缝后的动能。<MathFormula
            tex="s=+1"
          />
          对应向右穿过窄缝，<MathFormula tex="s=-1" /> 对应向左。
        </p>
        <div class="magnetic-motion-equation">
          <MathFormula display tex="\Delta E_{k,0}=s\,q\,U(t_{0,n})" />
        </div>
        <p>
          有限模型按每段恒定电压分别计算速度和位移。若粒子仍在缝中时电压换向，电场力随即反向，粒子就可能减速或折返。
        </p>
        <div class="magnetic-motion-equation">
          <MathFormula
            display
            tex="\frac{dv_x}{dt}=\frac{qU(t)}{mg},\qquad \frac{dx}{dt}=v_x"
          />
        </div>
        <div class="magnetic-motion-equation">
          <MathFormula
            display
            tex="\Delta E_k=\frac{m}{2}(v_{x,\mathrm{out}}^2-v_{x,\mathrm{in}}^2)"
          />
        </div>
        <p>
          粒子每次进缝到下次进缝所用的时间等于盒内半圈时间，加上本次过缝时间
          <MathFormula tex="\tau_{g,n}" />。
        </p>
        <div class="magnetic-motion-equation">
          <MathFormula
            display
            tex="t_{g,n+1}-t_{g,n}=\frac{T_{\mathrm c}}{2}+\tau_{g,n}"
          />
        </div>
        <p>
          分别记两粒子第 <MathFormula tex="n" /> 次进缝的时刻为
          <MathFormula tex="t_{g,n}" />（有限）和
          <MathFormula tex="t_{0,n}" />（瞬时），两者对应的射频相位差为
        </p>
        <div class="magnetic-motion-equation">
          <MathFormula
            display
            tex="\Delta\phi_n=\omega_{\mathrm{RF}}(t_{g,n}-t_{0,n})"
          />
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.transit-diagram {
  display: block;
  width: 100%;
  max-height: min(50vh, 460px);
  font:
    600 19px system-ui,
    sans-serif;
  fill: #29443e;
}
.dee-boundary {
  fill: #f0f5f3;
  stroke: #526e66;
  stroke-width: 2;
}
.dee-edges {
  stroke: #a6a286;
  fill: none;
  stroke-width: 1.5;
}
.transit-track {
  fill: none;
  stroke-width: 2.5;
  vector-effect: non-scaling-stroke;
}
.transit-track.reference {
  stroke: #2563ad;
  stroke-dasharray: 6 4;
}
.transit-track.actual {
  stroke: #bd4235;
}
.particle.reference {
  fill: #fff;
  stroke: #2563ad;
  stroke-width: 2;
}
.particle.actual {
  fill: #bd4235;
}
.transit-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  padding: 12px 14px 0;
  color: var(--muted);
  font-size: 13px;
}
.transit-legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-variant-numeric: tabular-nums;
}
.transit-legend .reference::before,
.transit-legend .actual::before {
  content: "";
  width: 14px;
  border-top: 2px solid #bd4235;
}
.transit-legend .reference::before {
  border-top: 2px dashed #2563ad;
}
.transit-parameters {
  display: grid;
  gap: 8px;
  margin-bottom: 8px;
}
.transit-parameters + p {
  margin-bottom: 10px;
}
.transit-playback .magnetic-motion-slider {
  margin-bottom: 0;
}
.energy-comparison {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 8px;
}
</style>
