<script setup>
import { nextTick, onMounted, onUnmounted, reactive, ref } from "vue";
import ExperimentLayout from "../../components/ExperimentLayout.vue";
import MathFormula from "../../components/MathFormula.vue";
import CyclotronParameters from "./CyclotronParameters.vue";
import TransitComparison from "./TransitComparison.vue";
import VoltagePlot from "./VoltagePlot.vue";
import { mountCyclotron, VIEWS } from "./simulation.js";
import "../magnetic-motion/experiment.css";

defineProps({ experiment: { type: Object, required: true } });
const canvas = ref(null);
const transit = ref(null);
const tabList = ref(null);
const mode = ref("ideal");
const modes = [
  { id: "ideal", title: "理想模型" },
  { id: "transit", title: "有限过缝时间" },
];
const view = ref(0);
const reading = reactive({});
const options = reactive({
  particle: 0,
  voltage: 50000,
  field: 0.5,
  radius: 0.6,
  speed: 4,
  spin: false,
});
let scene;

onMounted(() => {
  scene = mountCyclotron(canvas.value, options, reading);
});
onUnmounted(() => scene?.dispose());

function setParameter(name, value) {
  options[name] = value;
  scene?.parametersChanged();
}

function setView(index) {
  view.value = index;
  options.spin = false;
  scene?.setView(index);
}

function rotate(event) {
  if (scene?.pointerMove(event)) view.value = null;
}

function pauseWhenHidden() {
  options.spin = false;
  scene?.pause();
  transit.value?.pause();
}

function setMode(value) {
  if (mode.value === value) return;
  pauseWhenHidden();
  mode.value = value;
}

async function navigateTabs(event) {
  const index = modes.findIndex(({ id }) => id === mode.value);
  let next;
  if (event.key === "Home") next = 0;
  else if (event.key === "End") next = modes.length - 1;
  else if (event.key === "ArrowRight") next = (index + 1) % modes.length;
  else if (event.key === "ArrowLeft")
    next = (index + modes.length - 1) % modes.length;
  else return;
  event.preventDefault();
  setMode(modes[next].id);
  await nextTick();
  tabList.value.querySelectorAll("button")[next].focus();
}

function spinChanged() {
  if (options.spin) view.value = null;
  scene?.invalidate();
}
</script>

<template>
  <ExperimentLayout :experiment="experiment" @hide="pauseWhenHidden">
    <template #content>
      <div
        ref="tabList"
        class="cyclotron-modes magnetic-motion-buttons"
        role="tablist"
        aria-label="回旋加速器模型"
        @keydown="navigateTabs"
      >
        <button
          v-for="tab in modes"
          :id="`cyclotron-tab-${tab.id}`"
          :key="tab.id"
          type="button"
          class="lab-button"
          role="tab"
          :aria-selected="mode === tab.id"
          :tabindex="mode === tab.id ? 0 : -1"
          :aria-controls="`cyclotron-${tab.id}`"
          @click="setMode(tab.id)"
        >
          {{ tab.title }}
        </button>
      </div>
      <main
        v-show="mode === 'ideal'"
        id="cyclotron-ideal"
        class="magnetic-motion cyclotron-ideal"
        role="tabpanel"
        aria-labelledby="cyclotron-tab-ideal"
      >
        <figure class="magnetic-motion-stage">
          <canvas
            ref="canvas"
            class="draggable"
            aria-label="回旋加速器三维模型和粒子轨迹"
            @pointerdown="scene?.pointerDown($event)"
            @pointermove="rotate"
            @lostpointercapture="scene?.releasePointer($event)"
            @wheel.prevent="scene?.zoom($event.deltaY)"
          ></canvas>
          <VoltagePlot
            :time="reading.halfTurns"
            :duration="reading.plotDuration"
          />
          <div class="magnetic-motion-stage-actions magnetic-motion-buttons">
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
              直达出口
            </button>
          </div>
          <figcaption>
            拖动旋转视角，滚轮缩放。理想模型把过缝视为瞬时，粒子在图中穿过窄缝时，电压游标停在过缝时刻。
          </figcaption>
        </figure>

        <div class="magnetic-motion-panel">
          <section class="magnetic-motion-card">
            <h2>视角与参数</h2>
            <div
              class="magnetic-motion-buttons"
              role="group"
              aria-label="观察视角"
            >
              <button
                v-for="(preset, index) in VIEWS"
                :key="preset.name"
                class="lab-button"
                :aria-pressed="view === index"
                @click="setView(index)"
              >
                {{ preset.name }}
              </button>
            </div>
            <CyclotronParameters :options="options" @change="setParameter" />
            <div class="magnetic-motion-options">
              <label
                ><input
                  type="checkbox"
                  v-model="options.spin"
                  @change="spinChanged"
                />自动旋转</label
              >
              <label
                >动画速度
                <select v-model.number="options.speed">
                  <option
                    v-for="rate in [1, 2, 4, 8, 16]"
                    :key="rate"
                    :value="rate"
                  >
                    {{ rate }}×
                  </option>
                </select>
              </label>
            </div>
          </section>

          <section class="magnetic-motion-card">
            <h2>实时数据</h2>
            <dl class="magnetic-motion-reading">
              <dt>当前位置</dt>
              <dd>{{ reading.position }}</dd>
              <dt>已加速次数</dt>
              <dd>{{ reading.n }}</dd>
              <dt>当前速率</dt>
              <dd>{{ reading.speed }}</dd>
              <dt>当前回旋半径</dt>
              <dd>{{ reading.radius }}</dd>
              <dt>当前动能</dt>
              <dd>{{ reading.energy }}</dd>
              <dt>回旋周期 <MathFormula tex="T_{\mathrm c}" /></dt>
              <dd data-testid="cyclotron-period">
                {{ reading.period }}（{{ reading.frequency }}）
              </dd>
              <dt>累计回旋时间</dt>
              <dd>{{ reading.time }}</dd>
            </dl>
            <p
              v-if="reading.finished"
              class="magnetic-motion-result"
              role="status"
            >
              粒子已从 D 型盒边缘引出。
            </p>
          </section>

          <section class="magnetic-motion-card">
            <h2>各部分结构的功能</h2>
            <p>
              <b>磁极</b>在两盒所在区域产生垂直盒面的匀强磁场。<b>D 型金属盒</b
              >屏蔽加速电场，粒子在盒内做匀速圆周运动。
            </p>
            <p>
              <b>高频交变电源</b
              >在窄缝间建立电场。模型采用非相对论近似，忽略过缝时间与磁场对过缝轨迹的影响。粒子由<b
                >粒子源 S</b
              >近似从静止出发，每过一次窄缝增加动能 <MathFormula tex="qU" />。
            </p>
            <p>
              <b>引出装置</b>将到达 D
              型盒边缘的粒子导出。动画用沿径向的箭头示意引出方向。
            </p>
          </section>

          <section class="magnetic-motion-card">
            <h2>分步推导</h2>
            <details>
              <summary>首次加速后的速率和半径</summary>
              <p>从静止出发，过缝时电场做功，进入盒后由洛伦兹力提供向心力。</p>
              <div class="magnetic-motion-equation">
                <MathFormula
                  display
                  tex="qU=\frac12mv_1^2\quad\Longrightarrow\quad v_1=\sqrt{\frac{2qU}{m}}"
                />
              </div>
              <div class="magnetic-motion-equation">
                <MathFormula
                  display
                  tex="qv_1B=\frac{mv_1^2}{r_1}\quad\Longrightarrow\quad r_1=\frac{mv_1}{qB}"
                />
              </div>
              <p>
                当前参数下，首次过缝后的速率为
                {{ reading.firstSpeed }}，回旋半径为 {{ reading.firstRadius }}。
              </p>
            </details>
            <details>
              <summary>第 n 次加速后的速率和半径</summary>
              <p>磁场中的洛伦兹力始终与速度垂直。每次过缝增加的动能相同。</p>
              <div class="magnetic-motion-equation">
                <MathFormula display tex="E_{k,n}=nqU=\frac12mv_n^2" />
              </div>
              <div class="magnetic-motion-equation">
                <MathFormula
                  display
                  tex="v_n=\sqrt n\,v_1,\qquad r_n=\sqrt n\,r_1"
                />
              </div>
              <p>
                按当前参数外推，第十次过缝后的速率为
                {{ reading.tenthSpeed }}，回旋半径为 {{ reading.tenthRadius }}。
              </p>
            </details>
            <details>
              <summary>交变电压与回旋周期</summary>
              <p>
                非相对论近似下，回旋周期与速率无关。粒子每走半圈回到窄缝，电压也在此时反向。
              </p>
              <div class="magnetic-motion-equation">
                <MathFormula
                  display
                  tex="T_{\mathrm c}=\frac{2\pi r}{v}=\frac{2\pi m}{qB}"
                />
              </div>
              <div class="magnetic-motion-equation">
                <MathFormula
                  display
                  tex="T_{\mathrm{RF}}=T_{\mathrm c},\qquad f_{\mathrm{RF}}=\frac{1}{T_{\mathrm c}}"
                />
              </div>
              <p>
                当前回旋周期为 {{ reading.period }}（{{ reading.frequency }}）。
              </p>
            </details>
            <details>
              <summary>理想最大速率和动能</summary>
              <p>令回旋半径等于 D 型盒半径 <MathFormula tex="R" />。</p>
              <div class="magnetic-motion-equation">
                <MathFormula display tex="v_{\max}=\frac{qBR}{m}" />
              </div>
              <div class="magnetic-motion-equation">
                <MathFormula
                  display
                  tex="E_{k,\max}=\frac12mv_{\max}^2=\frac{q^2B^2R^2}{2m}"
                />
              </div>
              <p>
                当前理想上限为 {{ reading.limitSpeed }}，对应动能
                {{
                  reading.limitEnergy
                }}。对指定粒子，提高过缝电压会减少达到上限所需的加速次数。
              </p>
            </details>
            <details>
              <summary>加速次数和总时间</summary>
              <p>
                理想估算把加速次数视为连续量，并用每次过缝后约半圈的时间计算总时间。
              </p>
              <div class="magnetic-motion-equation">
                <MathFormula display tex="n\approx\frac{E_{k,\max}}{qU}" />
              </div>
              <div class="magnetic-motion-equation">
                <MathFormula
                  display
                  tex="t\approx n\frac{T_{\mathrm c}}2=\frac{\pi BR^2}{2U}"
                />
              </div>
              <p>
                当前估算约 {{ reading.estimateCount }} 次，耗时
                {{
                  reading.estimateTime
                }}。图中轨道按圆弧与盒壁的实际交点计算，粒子在第
                {{ reading.exitCount }} 次加速后引出。
              </p>
            </details>
          </section>
        </div>
      </main>
      <TransitComparison
        v-show="mode === 'transit'"
        id="cyclotron-transit"
        ref="transit"
        role="tabpanel"
        aria-labelledby="cyclotron-tab-transit"
        :options="options"
        @change="setParameter"
      />
    </template>
  </ExperimentLayout>
</template>

<style scoped>
.cyclotron-modes {
  width: 100%;
  max-width: 1440px;
  margin: 0 auto;
  padding: 16px 24px 0;
}

.cyclotron-modes [aria-selected="true"] {
  background: #e5f1eb;
  border-color: var(--accent);
  color: var(--accent);
}

@media (max-width: 800px) {
  .cyclotron-modes {
    padding: 12px 12px 0;
  }
}
</style>
