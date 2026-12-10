<script setup lang="ts">
import { useId } from 'vue';

defineProps<{
  /** The label as HTML. */
  label: string;
}>();

const checked = defineModel<boolean>({ required: true });
const id = useId();
</script>

<template>
  <!-- pl-6 + -indent-6: wrapped lines align with text, not checkbox. [&_*]:indent-0: reset for child elements (e.g. pills). -->
  <label class="inline-block pl-6 -indent-6 [&_*]:indent-0" :for="id">
    <input :id="id" v-model="checked" class="mr-2 rounded-sm text-primary focus:border-secondary focus:ring-0 focus:ring-offset-0" type="checkbox" /><span
      v-html="label"
    ></span>
  </label>
</template>
