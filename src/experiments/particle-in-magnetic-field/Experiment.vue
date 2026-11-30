<script setup>
import { onMounted, onUnmounted, reactive, ref } from "vue";
import ExperimentLayout from "../../components/ExperimentLayout.vue";
import { mountParticleOrbit } from "./simulation.js";
import "../magnetic-motion/experiment.css";

defineProps({ experiment: { type: Object, required: true } });
const canvas = ref(null);
const reading = reactive({ degrees: 90 });
const options = reactive({
  locus: true,
  bounds: false,
  velocity: true,
  answer: false,
  speed: 1,
});
let scene;

onMounted(() => {
  scene = mountParticleOrbit(canvas.value, options, reading);
});
onUnmounted(() => scene?.dispose());
</script>

<template>
  <ExperimentLayout :experiment="experiment" @hide="scene?.pause()">
    <template #content>
      <main class="magnetic-motion">
        <figure class="magnetic-motion-stage">
          <canvas
            ref="canvas"
            class="draggable"
            aria-label="α 粒子从放射源出发，在匀强磁场中偏转并打到感光干板"
            @pointerdown="scene?.pointerDown($event)"
            @pointermove="scene?.pointerMove($event)"
            @lostpointercapture="scene?.releasePointer($event)"
          ></canvas>
          <figcaption>拖动圆心手柄或调节角度，改变粒子发射方向。</figcaption>
        </figure>

        <div class="magnetic-motion-panel">
          <section class="magnetic-motion-card">
            <h2>轨迹圆调节</h2>
            <label class="magnetic-motion-slider">
              <span
                >圆心方位角 θ
                <strong>{{ reading.degrees.toFixed(1) }}°</strong></span
              >
              <input
                type="range"
                aria-label="圆心方位角 θ"
                min="0"
                max="360"
                step="0.1"
                :value="reading.degrees"
                @input="scene?.setTheta($event.target.valueAsNumber)"
              />
            </label>
            <div class="magnetic-motion-buttons">
              <button class="lab-button primary" @click="scene?.fire()">
                发射粒子
              </button>
              <button
                class="lab-button"
                :disabled="!reading.active"
                @click="scene?.togglePause()"
              >
                {{ reading.paused && reading.active ? "继续" : "暂停" }}
              </button>
              <button
                class="lab-button"
                @click="scene?.setTheta(reading.degrees)"
              >
                粒子回到 S
              </button>
            </div>
            <div class="magnetic-motion-buttons">
              <button class="lab-button" @click="scene?.sweep()">
                扫描演示
              </button>
              <button class="lab-button" @click="scene?.clearHits()">
                清除命中点
              </button>
              <button
                class="lab-button"
                :aria-pressed="options.answer"
                @click="
                  options.answer = !options.answer;
                  scene?.invalidate();
                "
              >
                显示答案区域
              </button>
            </div>
            <div class="magnetic-motion-options" @change="scene?.invalidate()">
              <label
                ><input
                  type="checkbox"
                  v-model="options.locus"
                />圆心轨迹</label
              >
              <label
                ><input type="checkbox" v-model="options.bounds" />边界圆</label
              >
              <label
                ><input
                  type="checkbox"
                  v-model="options.velocity"
                />速度箭头</label
              >
              <label
                >动画速度
                <select v-model.number="options.speed">
                  <option value="0.5">0.5×</option>
                  <option value="1">1×</option>
                  <option value="2">2×</option>
                  <option value="4">4×</option>
                </select>
              </label>
            </div>
          </section>

          <section class="magnetic-motion-card">
            <h2>实时数据</h2>
            <dl class="magnetic-motion-reading">
              <dt>轨迹圆圆心</dt>
              <dd>{{ reading.center }}</dd>
              <dt>轨迹圆最高点</dt>
              <dd>{{ reading.top }}</dd>
              <dt>能否命中干板</dt>
              <dd>{{ reading.hit }}</dd>
              <dt>命中位置（相对 O′）</dt>
              <dd>{{ reading.point }}</dd>
              <dt>累计命中范围</dt>
              <dd>{{ reading.range }}</dd>
            </dl>
          </section>

          <section class="magnetic-motion-card">
            <h2>已知条件</h2>
            <p>
              磁场 B = 0.60 T，方向垂直纸面向里。放射源 S 距感光干板 16
              cm，向各方向发射速率为 3.0×10⁶ m/s、荷质比 q/m = 5.0×10⁷ C/kg 的 α
              粒子。求干板上能被打中的区域长度。
            </p>
          </section>

          <section class="magnetic-motion-card">
            <details>
              <summary>解题思路</summary>
              <ol>
                <li>
                  由 r = v/[(q/m)B] 得 r = 10 cm。轨迹圆都经过 S，圆心构成以 S
                  为圆心、半径 10 cm 的圆。
                </li>
                <li>
                  轨迹圆要碰到干板，其圆心高度至少为 16 − 10 = 6 cm，也就是 sin
                  θ ≥ 0.6。
                </li>
                <li>
                  α
                  粒子带正电，在向里的磁场中逆时针运动，先到达右侧交点。相切时两个交点重合。
                </li>
                <li>
                  最靠左的可命中圆心为 (−8, 6)，此时轨迹圆与干板相切，切点在 O′
                  左侧 8 cm。右侧极限命中点 P 满足 SP = 2r，所以它到 O′ 的距离为
                  √(20² − 16²) = 12 cm，对应圆心 (6, 8)。
                </li>
              </ol>
              <p class="magnetic-motion-result">
                命中区域长度 = 8 + 12 = 20 cm
              </p>
            </details>
          </section>
        </div>
      </main>
    </template>
  </ExperimentLayout>
</template>
