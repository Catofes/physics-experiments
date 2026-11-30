<script setup>
import RangeControl from "../../components/RangeControl.vue";
import { PARTICLES } from "./simulation.js";

defineProps({
  options: { type: Object, required: true },
  rf: Boolean,
});
const emit = defineEmits(["change"]);
</script>

<template>
  <div>
    <div class="magnetic-motion-buttons" role="group" aria-label="粒子种类">
      <button
        v-for="(particle, index) in PARTICLES"
        :key="particle.name"
        class="lab-button"
        :aria-pressed="options.particle === index"
        @click="emit('change', 'particle', index)"
      >
        {{ particle.name }}
      </button>
    </div>
    <div class="cyclotron-parameters">
      <RangeControl
        :label="rf ? '电压幅值 U₀' : '加速电压 U'"
        unit="kV"
        :min="20"
        :max="100"
        :step="5"
        :model-value="options.voltage / 1000"
        @update:model-value="emit('change', 'voltage', $event * 1000)"
      />
      <RangeControl
        label="磁感应强度 B"
        unit="T"
        :min="0.2"
        :max="1"
        :step="0.05"
        :digits="2"
        :model-value="options.field"
        @update:model-value="emit('change', 'field', $event)"
      />
      <RangeControl
        label="D 型盒半径 R"
        unit="m"
        :min="0.3"
        :max="0.9"
        :step="0.05"
        :digits="2"
        :model-value="options.radius"
        @update:model-value="emit('change', 'radius', $event)"
      />
    </div>
  </div>
</template>

<style scoped>
.cyclotron-parameters {
  display: grid;
  gap: 8px;
  margin: 12px 0;
}
</style>
