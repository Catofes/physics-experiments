<script setup>
import { onMounted, onUnmounted, reactive, ref } from "vue";
import ExperimentLayout from "../../components/ExperimentLayout.vue";
import { mountTwoRegionOrbit } from "./simulation.js";
import "../magnetic-motion/experiment.css";

defineProps({ experiment: { type: Object, required: true } });
const canvas = ref(null);
const reading = reactive({ ratio: 2 });
const options = reactive({ guide: true, radius: true, speed: 1 });
const presets = [
  { value: 2, label: "2" },
  { value: 3 / 2, label: "3/2" },
  { value: 4 / 3, label: "4/3" },
  { value: 5 / 4, label: "5/4" },
  { value: 6 / 5, label: "6/5" },
];
let scene;

onMounted(() => {
  scene = mountTwoRegionOrbit(canvas.value, options, reading);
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
            aria-label="负电荷在两侧匀强磁场中的左右半圆轨迹"
          ></canvas>
          <figcaption>
            左区磁场较强，轨迹半径较小。两区磁场方向均垂直纸面向里。
          </figcaption>
        </figure>

        <div class="magnetic-motion-panel">
          <section class="magnetic-motion-card">
            <h2>磁场比值 B₁/B₂</h2>
            <div
              class="magnetic-motion-buttons"
              role="group"
              aria-label="比值预设"
            >
              <button
                v-for="preset in presets"
                :key="preset.label"
                class="lab-button"
                :aria-pressed="reading.ratio === preset.value"
                @click="scene?.setRatio(preset.value)"
              >
                {{ preset.label }}
              </button>
            </div>
            <label class="magnetic-motion-slider">
              <span
                >自定义比值
                <strong>{{ Number(reading.ratio.toFixed(4)) }}</strong></span
              >
              <input
                type="range"
                aria-label="自定义比值"
                min="1.05"
                max="3"
                step="0.01"
                :value="reading.ratio"
                @input="scene?.setRatio($event.target.valueAsNumber)"
              />
            </label>
            <div class="magnetic-motion-buttons">
              <button
                class="lab-button primary"
                :disabled="reading.active && !reading.paused"
                @click="scene?.play()"
              >
                {{ reading.paused ? "继续" : "开始" }}
              </button>
              <button
                class="lab-button"
                :disabled="!reading.active || reading.paused"
                @click="scene?.pause()"
              >
                暂停
              </button>
              <button class="lab-button" @click="scene?.reset()">重置</button>
            </div>
            <div class="magnetic-motion-options" @change="scene?.invalidate()">
              <label
                ><input
                  type="checkbox"
                  v-model="options.guide"
                />辅助整圆</label
              >
              <label
                ><input
                  type="checkbox"
                  v-model="options.radius"
                />半径与圆心</label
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
              <dt>判据 1/(k−1)</dt>
              <dd>{{ reading.criterion }}</dd>
              <dt>已走半圆</dt>
              <dd>左 {{ reading.leftArcs }} / 右 {{ reading.rightArcs }}</dd>
              <dt>当前位置</dt>
              <dd>{{ reading.position }}</dd>
              <dt>运动时间</dt>
              <dd>{{ reading.time }} πr₁/v</dd>
            </dl>
            <p class="magnetic-motion-result" role="status">
              {{ reading.message }}
            </p>
          </section>

          <section class="magnetic-motion-card">
            <h2>已知条件</h2>
            <p>
              负电荷从原点 O 沿 −x 方向射出。x &lt; 0 和 x &gt; 0
              分别有磁感应强度为 B₁ 和 B₂ 的匀强磁场，且 B₁ &gt;
              B₂。两区域的磁场方向均垂直纸面向里。求粒子能再次经过 O
              的磁场比值。
            </p>
          </section>

          <section class="magnetic-motion-card">
            <details>
              <summary>解题思路</summary>
              <ol>
                <li>
                  负电荷在两个区域都沿顺时针方向做匀速圆周运动，半径分别为 r₁ =
                  mv/(|q|B₁) 和 r₂ = mv/(|q|B₂)。
                </li>
                <li>
                  粒子每次越过 y 轴时速度都沿 ±x 方向。一个左半圆使 y 增加
                  2r₁，一个右半圆使 y 减少 2r₂。
                </li>
                <li>
                  因 r₂ &gt; r₁，每对左右半圆结束时 y 都小于 0。再次经过 O
                  只能发生在走完 n 个右半圆和 n+1 个左半圆时，此时 2(n+1)r₁ =
                  2nr₂。
                </li>
                <li>
                  回到 O 时粒子沿 +x 方向运动，用时 [(n+1)πr₁ + nπr₂]/v =
                  2(n+1)πr₁/v。
                </li>
              </ol>
              <p class="magnetic-motion-result">
                B₁/B₂ = r₂/r₁ = (n+1)/n，其中 n = 1, 2, 3, …
              </p>
            </details>
          </section>
        </div>
      </main>
    </template>
  </ExperimentLayout>
</template>
