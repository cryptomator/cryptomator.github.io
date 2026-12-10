<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { altchaStrings, type AltchaMessages } from './altcha-strings';

const props = defineProps<{
  challengeUrl: string;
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
// Only the mode that applies is passed: a floating widget intercepts its form's submit only while `auto` is unset,
// and a bound `undefined` would reach the widget as a property.
const mode = computed(() => (props.auto ? { auto: props.auto } : { display: 'floating' }));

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
  // altcha reads its strings from a global store per language, which its script creates before it defines the element.
  void customElements.whenDefined('altcha-widget').then(() => {
    const lang = document.documentElement.lang;
    const { i18n } = globalThis.$altcha;
    i18n.set(lang, { ...i18n.get(lang), ...altchaStrings(props.strings) });
  });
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
    :challenge="challengeUrl"
    configuration='{"hideLogo":true,"hideFooter":true}'
    v-bind="mode"
    @statechange="onStateChange"
    @load="ready = true"
  ></altcha-widget>
</template>
