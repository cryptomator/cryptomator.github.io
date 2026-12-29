<script setup lang="ts">
import { reactive, ref, useTemplateRef } from 'vue';
import Captcha from '@/islands/shared/Captcha.vue';
import Checkbox from '@/islands/shared/Checkbox.vue';
import type { AltchaMessages } from '@/islands/shared/altcha-strings';
import { useApiForm } from './useApiForm';
import { markInvalid } from '@/islands/shared/form-validity';

const props = defineProps<{
  apiBaseUrl: string;
  whitePaperId: string;
  lang: string;
  m: Record<string, string>;
  altchaStrings: AltchaMessages;
}>();

const form = useTemplateRef<HTMLFormElement>('form');
const captcha = useTemplateRef<InstanceType<typeof Captcha>>('captcha');
const submitData = reactive({
  whitePaperId: props.whitePaperId,
  firstName: '',
  lastName: '',
  email: '',
  company: '',
  captcha: null as string | null,
  acceptNewsletter: false,
  language: props.lang,
});
const { feedback, request } = useApiForm(form, `${props.apiBaseUrl}/connect/contact/request-white-paper`, submitData);
const acceptTerms = ref(false);
const captchaState = ref<string | null>(null);

function onSubmit() {
  request();
  captcha.value?.reset();
}
</script>

<template>
  <form ref="form" @submit.prevent="onSubmit">
    <div v-show="!feedback.success" class="max-w-xl">
      <div class="mb-6 grid grid-cols-2 gap-6">
        <div class="col-span-2 md:col-span-1">
          <label for="firstName" class="label-uppercase mb-2">{{ m.white_paper_first_name }} <span class="text-red-500" aria-label="required">*</span></label>
          <input
            id="firstName"
            v-model="submitData.firstName"
            type="text"
            name="firstName"
            class="input-box block w-full"
            maxlength="100"
            required
            aria-required="true"
            @blur="markInvalid"
          />
        </div>
        <div class="col-span-2 md:col-span-1">
          <label for="lastName" class="label-uppercase mb-2">{{ m.white_paper_last_name }} <span class="text-red-500" aria-label="required">*</span></label>
          <input
            id="lastName"
            v-model="submitData.lastName"
            type="text"
            name="lastName"
            class="input-box block w-full"
            maxlength="100"
            required
            aria-required="true"
            @blur="markInvalid"
          />
        </div>
        <div class="col-span-2 md:col-span-1">
          <label for="company" class="label-uppercase mb-2">{{ m.white_paper_company }}</label>
          <input id="company" v-model="submitData.company" type="text" name="company" class="input-box block w-full" maxlength="200" />
        </div>
        <div class="col-span-2 md:col-span-1">
          <label for="email" class="label-uppercase mb-2">{{ m.white_paper_email }} <span class="text-red-500" aria-label="required">*</span></label>
          <input
            id="email"
            v-model="submitData.email"
            type="email"
            name="email"
            class="input-box block w-full"
            required
            aria-required="true"
            @blur="markInvalid"
          />
        </div>
      </div>

      <p class="font-p mb-2 text-sm"><Checkbox v-model="acceptTerms" :label="m.accept_privacy" /></p>
      <p class="font-p mb-6 text-sm"><Checkbox v-model="submitData.acceptNewsletter" :label="m.accept_hub_newsletter_optional" /></p>

      <div role="alert">
        <p v-if="feedback.errorMessage" class="mb-2 text-sm text-red-600">{{ feedback.errorMessage }}</p>
      </div>
      <button
        :disabled="!captcha?.ready || feedback.inProgress || !acceptTerms || captchaState === 'verifying'"
        type="submit"
        class="btn btn-primary w-full md:w-64"
        data-umami-event="white-paper-form"
      >
        <i :class="feedback.inProgress ? 'fa-spinner fa-spin' : 'fa-download'" class="fa-solid" aria-hidden="true"></i>
        {{ m.white_paper_submit }}
      </button>
      <Captcha
        ref="captcha"
        :challenge-url="`${apiBaseUrl}/connect/contact/challenge`"
        :strings="altchaStrings"
        @statechange="captchaState = $event"
        @verified="submitData.captcha = $event"
      />
    </div>

    <div role="status">
      <section v-if="feedback.success" class="white-box max-w-xl">
        <div class="flex flex-col items-center justify-center gap-4 px-4 py-5 text-center md:p-6">
          <i class="fa-solid fa-check-circle text-7xl text-secondary" aria-hidden="true"></i>
          <h3 class="font-h3">{{ m.white_paper_success_title }}</h3>
          <p class="font-p max-w-md text-gray-600">{{ m.white_paper_success_message }}</p>
          <p class="inline-flex items-center gap-2 text-sm text-gray-500"><i class="fa-solid fa-envelope" aria-hidden="true"></i> {{ m.success_inbox_hint }}</p>
        </div>
      </section>
    </div>
  </form>
</template>
