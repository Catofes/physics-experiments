<script setup>
import { onMounted, onUnmounted, reactive, ref } from "vue";
import ExperimentLayout from "../../components/ExperimentLayout.vue";
import RangeControl from "../../components/RangeControl.vue";
import { mountCyclotron, PARTICLES, VIEWS } from "./simulation.js";
import "../magnetic-motion/experiment.css";

defineProps({ experiment: { type: Object, required: true } });
const canvas = ref(null);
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
}

function spinChanged() {
  if (options.spin) view.value = null;
  scene?.invalidate();
}
</script>

<template>
  <ExperimentLayout :experiment="experiment" @hide="pauseWhenHidden">
    <template #content>
      <main class="magnetic-motion">
        <figure class="magnetic-motion-stage">
          <canvas
            ref="canvas"
            class="draggable"
            aria-label="回旋加速器三维模型、粒子轨迹及缝隙电压随时间变化的图像"
            @pointerdown="scene?.pointerDown($event)"
            @pointermove="rotate"
            @lostpointercapture="scene?.releasePointer($event)"
            @wheel.prevent="scene?.zoom($event.deltaY)"
          ></canvas>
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
            拖动旋转视角，滚轮缩放。下方波形显示窄缝电压每隔 T/2 换向。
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
            <div
              class="magnetic-motion-buttons"
              role="group"
              aria-label="粒子种类"
            >
              <button
                v-for="(particle, index) in PARTICLES"
                :key="particle.name"
                class="lab-button"
                :aria-pressed="options.particle === index"
                @click="setParameter('particle', index)"
              >
                {{ particle.name }}
              </button>
            </div>
            <div class="cyclotron-parameters">
              <RangeControl
                label="加速电压 U"
                unit="kV"
                :min="20"
                :max="100"
                :step="5"
                :model-value="options.voltage / 1000"
                @update:model-value="setParameter('voltage', $event * 1000)"
              />
              <RangeControl
                label="磁感应强度 B"
                unit="T"
                :min="0.2"
                :max="1"
                :step="0.05"
                :digits="2"
                :model-value="options.field"
                @update:model-value="setParameter('field', $event)"
              />
              <RangeControl
                label="D 型盒半径 R"
                unit="m"
                :min="0.3"
                :max="0.9"
                :step="0.05"
                :digits="2"
                :model-value="options.radius"
                @update:model-value="setParameter('radius', $event)"
              />
            </div>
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
              <dt>回旋周期 T</dt>
              <dd>{{ reading.period }}（{{ reading.frequency }}）</dd>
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
              >近似从静止出发，每过一次窄缝增加动能 qU。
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
              <p>qU = ½mv₁²，故 v₁ = √(2qU/m) = {{ reading.firstSpeed }}。</p>
              <p>
                由 qv₁B = mv₁²/r₁ 得 r₁ = mv₁/(qB) = {{ reading.firstRadius }}。
              </p>
            </details>
            <details>
              <summary>第 n 次加速后的速率和半径</summary>
              <p>
                洛伦兹力始终不做功。由 nqU = ½mvₙ² 得 vₙ = √n · v₁，rₙ = √n ·
                r₁。
              </p>
              <p>
                按当前参数外推到 n = 10，v₁₀ = {{ reading.tenthSpeed }}，r₁₀ =
                {{ reading.tenthRadius }}。
              </p>
            </details>
            <details>
              <summary>交变电压与回旋周期</summary>
              <p>
                T = 2πr/v = 2πm/(qB)，与速率无关。粒子每隔 T/2
                到达窄缝一次，电压也每隔 T/2 反向一次，所以电源周期为 T。
              </p>
              <p>
                当前 T = {{ reading.period }}，f = {{ reading.frequency }}。
              </p>
            </details>
            <details>
              <summary>理想最大速率和动能</summary>
              <p>
                令轨道半径等于盒半径 R，得 vₘ = qBR/m =
                {{ reading.limitSpeed }}，Eₖₘ = q²B²R²/(2m) =
                {{ reading.limitEnergy }}。
              </p>
              <p>
                对指定粒子，理想能量上限由 B 与 R 决定。增大 U
                会增加每次过缝获得的动能，所需加速次数随之减少。
              </p>
            </details>
            <details>
              <summary>加速次数和总时间</summary>
              <p>
                连续估算 n ≈ Eₖₘ/(qU) = {{ reading.estimateCount }} 次，总时间 t
                ≈ nT/2 = πBR²/(2U) = {{ reading.estimateTime }}。
              </p>
              <p>
                半圆轨道的圆心逐次偏移。按逐段轨迹与盒壁的交点计算，当前参数下粒子在第
                {{ reading.exitCount }} 次加速后引出。
              </p>
            </details>
          </section>
        </div>
      </main>
    </template>
  </ExperimentLayout>
</template>

<style scoped>
.cyclotron-parameters {
  display: grid;
  gap: 8px;
  margin: 12px 0;
}
</style>
