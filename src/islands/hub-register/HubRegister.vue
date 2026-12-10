<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue';
import Captcha from '@/islands/shared/Captcha.vue';
import Checkbox from '@/islands/shared/Checkbox.vue';
import StepProgress from '@/islands/shared/StepProgress.vue';
import type { AltchaMessages } from '@/islands/shared/altcha-strings';
import { returnToHubUrl, useHubCE } from './useHubCE';
import { markInvalid } from '@/islands/shared/form-validity';

const props = defineProps<{
  apiBaseUrl: string;
  m: Record<string, string>;
  altchaStrings: AltchaMessages;
  workerUrl: string;
}>();

const form = useTemplateRef<HTMLFormElement>('form');
const emailInput = useTemplateRef<HTMLInputElement>('emailInput');
const captcha = useTemplateRef<InstanceType<typeof Captcha>>('captcha');
const { feedback, submitData, start, submit, registerHubCE } = useHubCE(props.apiBaseUrl, form);
const hydrated = ref(false);
const acceptTerms = ref(false);
const captchaState = ref<string | null>(null);
const steps = [
  props.m.hub_ce_registration_step_1_nav_title,
  props.m.hub_ce_registration_step_2_confirmation_nav_title,
  props.m.hub_ce_registration_step_3_license_nav_title,
];
const stepsTitle = (key: string) => props.m[key].replace('{step}', String(feedback.currentStep + 1)).replace('{total}', String(steps.length));
const returnUrl = computed(() => returnToHubUrl(submitData.returnUrl, submitData.session));

function onSubmit() {
  submit();
  captcha.value?.reset();
}

function onRegisterCaptchaVerified(payload: string) {
  submitData.captcha = payload;
  registerHubCE();
}

watch(
  () => feedback.currentStep,
  (step) => step === 0 && nextTick(() => emailInput.value?.focus()),
);

onMounted(() => {
  hydrated.value = true;
  start(new URLSearchParams(location.search));
  if (feedback.currentStep === 0) {
    nextTick(() => emailInput.value?.focus());
  }
});
</script>

<template>
  <section class="white-box px-4 py-5 md:grid md:min-h-110 md:grid-cols-3 md:gap-6 md:p-6">
    <!-- Nothing renders until the URL is read: a returning confirmation link opens on the last step, not the first. -->
    <header v-if="hydrated" class="mb-8 md:col-span-1 md:mt-4">
      <StepProgress
        :steps="steps"
        :current="feedback.currentStep"
        :revisitable="!feedback.success && !feedback.emailSent"
        :title="stepsTitle('hub_ce_registration_steps_title')"
        @select="feedback.currentStep = $event"
      />
    </header>

    <form v-if="hydrated" ref="form" class="md:col-span-2" novalidate @submit.prevent="onSubmit">
      <div v-if="feedback.currentStep === 0" class="grid grid-cols-6 gap-6">
        <div class="col-span-6 flex flex-col lg:col-span-4">
          <p class="font-p mb-2 hidden text-sm text-gray-500 md:block">{{ stepsTitle('hub_managed_steps_title') }}</p>
          <h2 class="font-h2 mb-6">{{ m.hub_ce_registration_step_1_title }}</h2>
          <input
            id="email"
            ref="emailInput"
            v-model="submitData.email"
            type="email"
            class="input-box mb-8 block w-full"
            :placeholder="m.hub_ce_registration_step_1_email_placeholder"
            :aria-label="m.hub_ce_registration_step_1_email_placeholder"
            required
            @blur="markInvalid"
          />
          <div class="mt-auto">
            <p :class="{ hidden: !feedback.errorMessage }" class="mb-2 text-sm text-red-600">{{ feedback.errorMessage }}</p>
            <button
              type="submit"
              :disabled="feedback.inProgress || !submitData.hubId || !submitData.returnUrl"
              class="btn btn-hub w-full md:w-64"
              data-umami-event="hub-ce-registration-step-1"
            >
              <i :class="feedback.inProgress ? 'fa-spinner fa-spin' : 'fa-chevron-right'" class="fa-solid" aria-hidden="true"></i>
              {{ m.hub_ce_registration_steps_next }}
            </button>
          </div>
        </div>
      </div>

      <div v-else-if="feedback.currentStep === 1 && !feedback.emailSent" class="gap-6 md:col-span-2">
        <div class="flex flex-col">
          <p class="font-p mb-2 hidden text-sm text-gray-500 md:block">{{ stepsTitle('hub_managed_steps_title') }}</p>
          <h2 class="font-h2 mb-6">{{ m.hub_ce_registration_step_2_confirmation_title }}</h2>
          <p class="font-p mb-6">{{ m.hub_ce_registration_step_2_instructions.replace('{email}', submitData.email) }}</p>
          <p class="font-p mb-2 text-sm"><Checkbox v-model="acceptTerms" :label="m.accept_hub_self_hosted_terms_and_privacy" /></p>
          <p class="font-p mb-2 text-sm"><Checkbox v-model="submitData.acceptNewsletter" :label="m.accept_hub_newsletter_optional" /></p>
          <div class="mt-auto">
            <p :class="{ hidden: !feedback.errorMessage }" class="mb-2 text-sm text-red-600">{{ feedback.errorMessage }}</p>
            <button
              :disabled="!captcha?.ready || feedback.inProgress || !acceptTerms || captchaState === 'verifying'"
              type="submit"
              class="btn btn-hub w-full md:w-64"
              data-umami-event="hub-managed-form"
            >
              <i :class="feedback.inProgress ? 'fa-spinner fa-spin' : 'fa-paper-plane'" class="fa-solid" aria-hidden="true"></i>
              {{ m.hub_managed_step_4_submit }}
            </button>
            <Captcha
              ref="captcha"
              :challenge-url="`${apiBaseUrl}/billing/session/challenge`"
              :worker-url="workerUrl"
              :strings="altchaStrings"
              @statechange="captchaState = $event"
              @verified="submitData.captcha = $event"
            />
          </div>
        </div>
      </div>

      <div v-else-if="feedback.currentStep === 1" class="gap-6 md:col-span-2">
        <div class="flex flex-col">
          <p class="font-p mb-2 hidden text-sm text-gray-500 md:block">{{ stepsTitle('hub_managed_steps_title') }}</p>
          <h2 class="font-h2 mb-6">{{ m.hub_ce_registration_step_2_confirmation_title }}</h2>
          <p class="font-p mb-6" v-html="m.hub_ce_registration_step_2_check_email"></p>
        </div>
      </div>

      <div v-else-if="feedback.currentStep === 2" class="grid grid-cols-6 gap-6 md:col-span-2">
        <div class="col-span-6 flex flex-col lg:col-span-4">
          <p class="font-p mb-2 hidden text-sm text-gray-500 md:block">{{ stepsTitle('hub_managed_steps_title') }}</p>
          <h2 class="font-h2 mb-6">{{ m.hub_ce_registration_step_3_license_title }}</h2>
          <!-- Invisible captcha (auto-solves on load), then registers the Hub CE license -->
          <div class="hidden" aria-hidden="true">
            <Captcha
              :challenge-url="`${apiBaseUrl}/billing/hub-ce/challenge`"
              :worker-url="workerUrl"
              :strings="altchaStrings"
              auto="onload"
              @statechange="captchaState = $event"
              @verified="onRegisterCaptchaVerified"
            />
          </div>
          <p v-if="feedback.sessionVerified && feedback.registered" class="font-p mb-8">{{ m.hub_ce_registration_step_3_success }}</p>
          <p :class="{ hidden: !feedback.errorMessage }" class="mb-2 text-sm text-red-600">{{ feedback.errorMessage }}</p>
          <div class="mt-auto">
            <a
              v-if="feedback.sessionVerified && feedback.registered && returnUrl"
              :href="returnUrl"
              class="btn btn-hub w-full md:w-64"
              data-umami-event="hub-ce-registration-return-to-hub"
            >
              <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
              {{ m.hub_billing_manage_license_key_transfer_action }}
            </a>
            <!-- A disabled stand-in for the return link until the registration has succeeded -->
            <button v-else type="button" disabled class="btn btn-hub w-full md:w-64">
              <i v-if="!feedback.errorMessage" class="fa-solid fa-spinner fa-spin mr-2" aria-hidden="true"></i>
              {{ m.hub_billing_manage_license_key_transfer_action }}
            </button>
          </div>
        </div>
      </div>
    </form>
  </section>
</template>
