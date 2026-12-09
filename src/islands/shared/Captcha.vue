<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { altchaStrings, type AltchaMessages } from './altcha-strings';

const props = defineProps<{
  challengeUrl: string;
  workerUrl: string;
  /** Solves on this trigger (e.g. `onload`) instead of the floating widget's form-submit interception. */
  auto?: string;
  strings: AltchaMessages;
}>();

const emit = defineEmits<{
  statechange: [state: string];
  verified: [payload: string];
}>();

interface AltchaWidget extends HTMLElement {
  getState?: () => string;
  reset?: () => void;
  verify?: () => void;
}

const widget = ref<AltchaWidget>();
/** The widget has mounted: its methods exist and its form's submit interception is attached. */
const ready = ref(false);
const stringsAttribute = computed(() => altchaStrings(props.strings));
// Only the mode that applies is passed: a bound `undefined` would reach the widget as a property and replace its
// default, and a floating widget intercepts its form's submit only while `auto` keeps that default.
const mode = computed(() => (props.auto ? { auto: props.auto } : { floating: 'auto' }));

function onStateChange(event: Event) {
  const { state, payload } = (event as CustomEvent<{ state: string; payload?: string }>).detail;
  emit('statechange', state);
  if (state === 'verified' && payload) {
    emit('verified', payload);
  }
}

onMounted(() => {
  // altcha defines its methods once its component has mounted, in the same step that attaches the submit
  // interception, and dispatches `load` a frame later.
  if (typeof widget.value?.getState === 'function') {
    ready.value = true;
  }
});

defineExpose({
  ready,
  reset: () => widget.value?.reset?.(),
  verify: () => widget.value?.verify?.(),
});
</script>

<template>
  <altcha-widget
    ref="widget"
    :challengeurl="challengeUrl"
    :workerurl="workerUrl"
    hidelogo=""
    hidefooter=""
    v-bind="mode"
    :strings="stringsAttribute"
    @statechange="onStateChange"
    @load="ready = true"
  ></altcha-widget>
</template>
