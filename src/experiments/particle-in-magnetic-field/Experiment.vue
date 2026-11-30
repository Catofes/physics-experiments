<script setup>
import { onMounted, onUnmounted, reactive, ref } from "vue";
import MathFormula from "../../components/MathFormula.vue";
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
                >圆心方位角 <MathFormula tex="\theta" />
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
              磁场垂直纸面向里。放射源 <MathFormula tex="S" /> 到干板的距离为
              <MathFormula
                tex="\ell"
              />，各方向发出的粒子速率相同。求干板上的命中区域长度。
            </p>
            <div class="magnetic-motion-equation">
              <MathFormula
                display
                tex="B=0.60\,\mathrm T,\qquad \ell=16\,\mathrm{cm}"
              />
            </div>
            <div class="magnetic-motion-equation">
              <MathFormula display tex="v=3.0\times10^6\,\mathrm{m/s}" />
            </div>
            <div class="magnetic-motion-equation">
              <MathFormula
                display
                tex="\frac{q}{m}=5.0\times10^7\,\mathrm{C/kg}"
              />
            </div>
          </section>

          <section class="magnetic-motion-card">
            <details>
              <summary>解题思路</summary>
              <ol>
                <li>
                  所有轨迹都是经过 <MathFormula tex="S" /> 的等半径圆。以
                  <MathFormula tex="S" /> 为原点，轨迹圆心
                  <MathFormula tex="C" /> 位于半径为
                  <MathFormula tex="r" /> 的圆上。
                  <div class="magnetic-motion-equation">
                    <MathFormula
                      display
                      tex="r=\frac{mv}{qB}=10\,\mathrm{cm}"
                    />
                  </div>
                  <div class="magnetic-motion-equation">
                    <MathFormula display tex="C=(r\cos\theta,\ r\sin\theta)" />
                  </div>
                </li>
                <li>
                  轨迹圆的最高点要达到干板。α
                  粒子带正电，沿逆时针方向运动，先到达右侧交点。相切时两个交点重合。
                  <div class="magnetic-motion-equation">
                    <MathFormula
                      display
                      tex="r\sin\theta+r\ge\ell\quad\Longrightarrow\quad\sin\theta\ge0.6"
                    />
                  </div>
                  <div class="magnetic-motion-equation">
                    <MathFormula
                      display
                      tex="x_C=r\cos\theta,\qquad h=\ell-r\sin\theta"
                    />
                  </div>
                  <div class="magnetic-motion-equation">
                    <MathFormula
                      display
                      tex="x_{\mathrm{hit}}=x_C+\sqrt{r^2-h^2}"
                    />
                  </div>
                </li>
                <li>
                  最靠左的可命中圆心与干板相切，命中点横坐标等于圆心横坐标。
                  <div class="magnetic-motion-equation">
                    <MathFormula
                      display
                      tex="x_{\min}=-\sqrt{r^2-(\ell-r)^2}=-8\,\mathrm{cm}"
                    />
                  </div>
                </li>
                <li>
                  干板上最靠右的可命中点为 <MathFormula tex="P" />。此时
                  <MathFormula tex="SP" /> 是轨迹圆的直径。
                  <div class="magnetic-motion-equation">
                    <MathFormula display tex="SP=2r" />
                  </div>
                  <div class="magnetic-motion-equation">
                    <MathFormula
                      display
                      tex="x_{\max}=\sqrt{(2r)^2-\ell^2}=12\,\mathrm{cm}"
                    />
                  </div>
                </li>
              </ol>
              <div class="magnetic-motion-result magnetic-motion-equation">
                <MathFormula display tex="x_{\max}-x_{\min}=20\,\mathrm{cm}" />
              </div>
            </details>
          </section>
        </div>
      </main>
    </template>
  </ExperimentLayout>
</template>
