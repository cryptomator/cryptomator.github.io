<script setup lang="ts">
import { reactive, ref, useTemplateRef } from 'vue';
import { subscribeToNewsletter } from '@/client/newsletter';
import Captcha from '@/islands/shared/Captcha.vue';
import Checkbox from '@/islands/shared/Checkbox.vue';
import type { AltchaMessages } from '@/islands/shared/altcha-strings';
import { formValid, markInvalid } from '@/islands/shared/form-validity';

const props = defineProps<{
  apiBaseUrl: string;
  listId: string;
  /** The instruction as HTML. */
  instruction: string;
  placeholder: string;
  subscribeLabel: string;
  acceptLabel: string;
  successEmoji: string;
  successText: string;
  inputClass: string;
  buttonClass: string;
  umamiEvent: string;
  altchaStrings: AltchaMessages;
  workerUrl: string;
}>();

const form = useTemplateRef<HTMLFormElement>('form');
const captcha = useTemplateRef<InstanceType<typeof Captcha>>('captcha');
const data = reactive({ email: '', captcha: null as string | null, acceptTerms: false, errorMessage: '', success: false, inProgress: false });
const captchaState = ref<string | null>(null);

function subscribe() {
  if (formValid(form.value, (message) => (data.errorMessage = message))) {
    data.inProgress = true;
    data.errorMessage = '';
    data.success = false;
    subscribeToNewsletter({ apiBaseUrl: props.apiBaseUrl, email: data.email, listId: props.listId, captcha: data.captcha }).then(
      () => {
        data.success = true;
        data.errorMessage = '';
        data.inProgress = false;
      },
      (error) => {
        data.success = false;
        data.errorMessage = error.message || 'Subscribing to newsletter failed.';
        data.inProgress = false;
      },
    );
  }
  captcha.value?.reset();
}
</script>

<template>
  <div>
    <form v-show="!data.success" ref="form" class="max-w-xl mx-auto mb-4" @submit.prevent="subscribe">
      <p class="font-p mb-4" v-html="instruction"></p>
      <div class="flex justify-center items-center rounded-sm bg-gray-300 mb-4">
        <input v-model="data.email" type="email" :class="inputClass" :placeholder="placeholder" :aria-label="placeholder" required @blur="markInvalid" />
        <button :disabled="!captcha?.ready || data.inProgress || !data.acceptTerms || captchaState === 'verifying'" type="submit" :class="buttonClass" class="shrink-0 flex items-center gap-1 btn rounded-l-none px-4" :data-umami-event="umamiEvent">
          <i :class="data.inProgress ? 'fa-spinner fa-spin' : 'fa-envelope'" class="fa-solid" aria-hidden="true"></i> {{ subscribeLabel }}
        </button>
        <Captcha ref="captcha" :challenge-url="`${apiBaseUrl}/connect/newsletter/challenge`" :worker-url="workerUrl" :strings="altchaStrings" @statechange="captchaState = $event" @verified="data.captcha = $event" />
      </div>
      <p class="font-p"><Checkbox v-model="data.acceptTerms" :label="acceptLabel" /></p>
      <p :class="{ hidden: !data.errorMessage }" class="text-sm text-red-600 mt-2">{{ data.errorMessage }}</p>
    </form>

    <div v-show="data.success" class="mb-4">
      <p class="font-p mb-4">{{ successEmoji }} {{ successText }}</p>
    </div>
  </div>
</template>
