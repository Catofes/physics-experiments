<script setup>
import { onMounted, onUnmounted, reactive, ref } from "vue";
import MathFormula from "../../components/MathFormula.vue";
import ExperimentLayout from "../../components/ExperimentLayout.vue";
import { mountTwoRegionOrbit } from "./simulation.js";
import "../magnetic-motion/experiment.css";

defineProps({ experiment: { type: Object, required: true } });
const canvas = ref(null);
const reading = reactive({ ratio: 2 });
const options = reactive({ guide: true, radius: true, speed: 4 });
const presets = [
  { value: 2, label: "2" },
  { value: 3 / 2, label: "3/2", tex: String.raw`\frac{3}{2}` },
  { value: 4 / 3, label: "4/3", tex: String.raw`\frac{4}{3}` },
  { value: 5 / 4, label: "5/4", tex: String.raw`\frac{5}{4}` },
  { value: 6 / 5, label: "6/5", tex: String.raw`\frac{6}{5}` },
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
          <div class="magnetic-motion-stage-actions">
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
              <button class="lab-button" @click="scene?.fastForward()">
                快进到结果
              </button>
            </div>
            <div
              class="magnetic-motion-speed"
              role="group"
              aria-label="播放速度"
            >
              <span>播放速度</span>
              <div class="magnetic-motion-buttons">
                <button
                  v-for="rate in [1, 2, 4, 8, 16]"
                  :key="rate"
                  class="lab-button"
                  :aria-pressed="options.speed === rate"
                  @click="options.speed = rate"
                >
                  {{ rate }}×
                </button>
              </div>
            </div>
          </div>
          <figcaption>
            左区磁场较强，轨迹半径较小。两区磁场方向均垂直纸面向里。
          </figcaption>
        </figure>

        <div class="magnetic-motion-panel">
          <section class="magnetic-motion-card">
            <h2>磁场比值 <MathFormula tex="k=B_1/B_2" /></h2>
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
                :aria-label="preset.label"
                @click="scene?.setRatio(preset.value)"
              >
                <MathFormula :tex="preset.tex ?? preset.label" />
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
            </div>
          </section>

          <section class="magnetic-motion-card">
            <h2>实时数据</h2>
            <dl class="magnetic-motion-reading">
              <dt>回归判据</dt>
              <dd>
                <MathFormula tex="\dfrac{1}{k-1}" /> =
                <span data-testid="return-criterion">{{
                  reading.criterion
                }}</span>
              </dd>
              <dt>已走半圆</dt>
              <dd>左 {{ reading.leftArcs }} / 右 {{ reading.rightArcs }}</dd>
              <dt>当前位置</dt>
              <dd>{{ reading.position }}</dd>
              <dt>运动时间</dt>
              <dd>
                <span data-testid="orbit-time">{{ reading.time }}</span>
                <MathFormula tex="\pi r_1/v" />
              </dd>
            </dl>
            <p class="magnetic-motion-result" role="status">
              {{ reading.message }}
            </p>
          </section>

          <section class="magnetic-motion-card">
            <h2>已知条件</h2>
            <p>
              负电荷从原点 <MathFormula tex="O" /> 沿
              <MathFormula tex="-x" />
              方向射出。左、右两区的磁场都垂直纸面向里，左区更强。求粒子能再次经过原点的磁场比值。
            </p>
            <div class="magnetic-motion-equation">
              <MathFormula
                display
                tex="B(x)=\begin{cases}B_1 &amp; x&lt;0\\ B_2 &amp; x&gt;0\end{cases},\qquad B_1&gt;B_2"
              />
            </div>
          </section>

          <section class="magnetic-motion-card">
            <details>
              <summary>解题思路</summary>
              <ol>
                <li>
                  负电荷在两侧都沿顺时针方向做匀速圆周运动。
                  <div class="magnetic-motion-equation">
                    <MathFormula
                      display
                      tex="r_1=\frac{mv}{|q|B_1},\qquad r_2=\frac{mv}{|q|B_2}"
                    />
                  </div>
                </li>
                <li>
                  粒子每次过分界线时，速度都沿
                  <MathFormula
                    tex="\pm x"
                  />。左半圆使纵坐标上升，右半圆使纵坐标下降。
                  <div class="magnetic-motion-equation">
                    <MathFormula
                      display
                      tex="\Delta y_{\mathrm L}=2r_1,\qquad \Delta y_{\mathrm R}=-2r_2"
                    />
                  </div>
                </li>
                <li>
                  每对半圆走完后，粒子都在原点下方。只能在第
                  <MathFormula tex="n+1" /> 个左半圆终点回到原点。
                  <div class="magnetic-motion-equation">
                    <MathFormula display tex="2(n+1)r_1-2nr_2=0" />
                  </div>
                </li>
                <li>
                  回到原点时粒子沿 <MathFormula tex="+x" /> 方向运动。
                  <div class="magnetic-motion-equation">
                    <MathFormula
                      display
                      tex="t=\frac{(n+1)\pi r_1+n\pi r_2}{v}"
                    />
                  </div>
                  <div class="magnetic-motion-equation">
                    <MathFormula display tex="t=\frac{2(n+1)\pi r_1}{v}" />
                  </div>
                </li>
              </ol>
              <div class="magnetic-motion-result magnetic-motion-equation">
                <MathFormula
                  display
                  tex="\frac{B_1}{B_2}=\frac{r_2}{r_1}=\frac{n+1}{n},\qquad n=1,2,3,\ldots"
                />
              </div>
            </details>
          </section>
        </div>
      </main>
    </template>
  </ExperimentLayout>
</template>
