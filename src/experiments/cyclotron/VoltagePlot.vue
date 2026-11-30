<script setup>
import { computed, onMounted, onUnmounted, ref } from "vue";
import MathFormula from "../../components/MathFormula.vue";
import { voltageWindow } from "./voltage-window.js";
import { squareWaveAt } from "./square-wave.js";

const props = defineProps({
  time: { type: Number, default: 0 },
  duration: { type: Number, default: 8 },
  halfPeriod: { type: Number, default: 1 },
  phase: { type: Number, default: 0 },
  showEntries: Boolean,
  reference: { type: Array, default: () => [] },
  actual: { type: Array, default: () => [] },
});

const root = ref(null);
const width = ref(360);
let observer;
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    width.value = Math.max(240, Math.round(entry.contentRect.width));
  });
  observer.observe(root.value);
});
onUnmounted(() => observer?.disconnect());

const height = computed(() => (props.showEntries ? 166 : 115));
const origin = 34;
const yMid = 48;
const amplitude = 27;
const viewport = computed(() =>
  voltageWindow(props.time, props.duration, props.halfPeriod),
);
const at = (time) =>
  origin +
  ((time - viewport.value.start) / viewport.value.span) *
    (width.value - origin - 14);
const y = (value) => yMid - amplitude * value;
const ticks = computed(() => {
  const { start, end, span } = viewport.value;
  const step = Math.max(1, Math.ceil(span / (width.value < 470 ? 4 : 8)));
  const values = [];
  for (let t = Math.ceil(start / step) * step; t <= end; t += step)
    values.push(t);
  return values;
});

const signal = computed(() => {
  const { start, end } = viewport.value;
  const halfPeriod = props.halfPeriod;
  let { polarity, nextFlip } = squareWaveAt(start, halfPeriod, props.phase);
  let path = `M${at(start)} ${y(polarity)}`;
  while (nextFlip < end) {
    polarity *= -1;
    path += `H${at(nextFlip)}V${y(polarity)}`;
    nextFlip += halfPeriod;
  }
  return path + `H${at(end)}`;
});

function visible(entries) {
  return entries.filter(
    ({ time }) => time >= viewport.value.start && time <= props.time,
  );
}
</script>

<template>
  <section ref="root" class="voltage-plot" aria-label="缝隙电压与时间">
    <div class="voltage-title">
      <h2>缝隙电压方波</h2>
      <span><MathFormula tex="U_{\mathrm{L}}-U_{\mathrm{R}}" /></span>
    </div>
    <svg
      :viewBox="`0 0 ${width} ${height}`"
      role="img"
      aria-label="电压波形和当前时刻游标"
    >
      <path :d="`M${origin} ${y(0)}H${width - 14}`" class="axis" />
      <g v-for="tick in ticks" :key="tick">
        <line
          :x1="at(tick)"
          :x2="at(tick)"
          y1="14"
          :y2="showEntries ? 137 : 85"
          class="grid"
        />
        <text :x="at(tick)" :y="height - 9" text-anchor="middle">
          {{ tick }}
        </text>
      </g>
      <text x="26" :y="y(1) + 4" text-anchor="end">+U₀</text>
      <text x="26" :y="y(-1) + 4" text-anchor="end">−U₀</text>
      <line
        class="voltage-cursor"
        :x1="at(time)"
        :x2="at(time)"
        y1="9"
        :y2="showEntries ? 137 : 86"
      />
      <path :d="signal" class="signal" />
      <g v-if="showEntries">
        <path
          :d="`M${origin} 100H${width - 14} M${origin} 126H${width - 14}`"
          class="axis"
        />
        <circle
          v-for="entry in visible(reference)"
          :key="entry.time"
          :cx="at(entry.time)"
          cy="100"
          r="4"
          class="reference-mark"
        >
          <title>瞬时模型第 {{ entry.index }} 次进缝</title>
        </circle>
        <circle
          v-for="entry in visible(actual)"
          :key="entry.time"
          :cx="at(entry.time)"
          cy="126"
          r="4"
          class="actual-mark"
        >
          <title>有限过缝第 {{ entry.index }} 次进缝</title>
        </circle>
      </g>
    </svg>
    <footer>
      <span v-if="showEntries" class="voltage-legend"
        ><i class="reference-mark"></i>瞬时进缝
        <i class="actual-mark"></i>有限过缝进缝</span
      >
      <span>横轴 <MathFormula tex="t/(T_{\mathrm c}/2)" /></span>
    </footer>
  </section>
</template>

<style scoped>
.voltage-plot {
  padding: 12px 12px 10px;
  border-top: 1px solid var(--border);
}
.voltage-title,
.voltage-plot footer {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 5px 12px;
}
.voltage-title h2 {
  font-size: 14px;
  margin: 0;
}
.voltage-title span,
.voltage-plot footer {
  color: var(--muted);
  font-size: 12px;
}
.voltage-plot svg {
  display: block;
  width: 100%;
  overflow: visible;
}
.voltage-plot svg text {
  fill: #475569;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.axis {
  stroke: #a8b8b3;
  fill: none;
}
.grid {
  stroke: #e3ebe7;
}
.signal {
  fill: none;
  stroke: #197266;
  stroke-width: 2.2;
  stroke-linejoin: round;
}
.voltage-cursor {
  stroke: #bf3f35;
  stroke-width: 1.7;
}
.voltage-legend {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.voltage-legend i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  display: inline-block;
}
.reference-mark {
  fill: #2563ad;
  background: #2563ad;
}
.actual-mark {
  fill: #bd4235;
  background: #bd4235;
}
</style>
