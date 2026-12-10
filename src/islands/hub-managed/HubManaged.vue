<script setup lang="ts">
import { nextTick, onMounted, ref, useTemplateRef, watch } from 'vue';
import Captcha from '@/islands/shared/Captcha.vue';
import Checkbox from '@/islands/shared/Checkbox.vue';
import StepProgress from '@/islands/shared/StepProgress.vue';
import type { AltchaMessages } from '@/islands/shared/altcha-strings';
import { useHubManaged } from './useHubManaged';
import { markInvalid } from '@/islands/shared/form-validity';

const props = defineProps<{
  apiBaseUrl: string;
  lang: string;
  hubManagedDomain: string;
  downloadsUrl: string;
  m: Record<string, string>;
  altchaStrings: AltchaMessages;
  workerUrl: string;
}>();

const form = useTemplateRef<HTMLFormElement>('form');
const captcha = useTemplateRef<InstanceType<typeof Captcha>>('captcha');
const lowQuantityDialog = useTemplateRef<HTMLDialogElement>('lowQuantityDialog');
const { feedback, submitData, validateEmail, validateSubdomain, validateQuantity, request } = useHubManaged(props.apiBaseUrl, props.lang, form);
const hydrated = ref(false);
const acceptTerms = ref(false);
const captchaState = ref<string | null>(null);
const steps = [
  props.m.hub_managed_step_1_nav_title,
  props.m.hub_managed_step_2_nav_title,
  props.m.hub_managed_step_3_nav_title,
  props.m.hub_managed_step_4_nav_title,
];
const stepsTitle = () => props.m.hub_managed_steps_title.replace('{step}', String(feedback.currentStep + 1)).replace('{total}', String(steps.length));
const subdomainToURL = (subdomain: string) => `https://${subdomain}.${props.hubManagedDomain}`;

/** Each step's button submits the form, so Enter in a step's field continues like the button does. */
function onSubmit() {
  if (feedback.currentStep === 0) {
    validateEmail();
  } else if (feedback.currentStep === 1) {
    validateSubdomain();
  } else if (feedback.currentStep === 2) {
    const quantity = Number(submitData.quantity);
    if (quantity > 0 && quantity < 3) {
      lowQuantityDialog.value?.showModal();
    } else {
      validateQuantity();
    }
  } else {
    request();
    captcha.value?.reset();
  }
}

function focusStepField() {
  nextTick(() => form.value?.querySelector<HTMLInputElement>('[data-step-field]')?.focus());
}

watch(() => feedback.currentStep, focusStepField);

onMounted(() => {
  hydrated.value = true;
  focusStepField();
});
</script>

<template>
  <form ref="form" novalidate @submit.prevent="onSubmit">
    <section class="white-box">
      <div v-show="!feedback.success" class="px-4 py-5 md:grid md:min-h-110 md:grid-cols-3 md:gap-6 md:p-6">
        <header class="mb-8 md:col-span-1 md:mt-4">
          <StepProgress :steps="steps" :current="feedback.currentStep" revisitable :title="stepsTitle()" @select="feedback.currentStep = $event" />
        </header>

        <div v-if="feedback.currentStep === 0" class="grid grid-cols-6 gap-6 md:col-span-2">
          <div class="col-span-6 flex flex-col lg:col-span-4">
            <p class="font-p mb-2 hidden text-sm text-gray-500 md:block">{{ stepsTitle() }}</p>
            <h2 class="font-h2 mb-6">{{ m.hub_managed_step_1_title }}</h2>
            <input
              id="email"
              v-model="submitData.email"
              type="email"
              class="input-box mb-8 block w-full"
              :placeholder="m.hub_managed_step_1_email_placeholder"
              :aria-label="m.hub_managed_step_1_email_placeholder"
              required
              data-step-field
              @blur="markInvalid"
            />
            <div class="mt-auto">
              <p :class="{ hidden: !feedback.errorMessage }" class="mb-2 text-sm text-red-600">{{ feedback.errorMessage }}</p>
              <button type="submit" :disabled="!hydrated || feedback.inProgress" class="btn btn-hub w-full md:w-64" data-umami-event="hub-managed-step-1">
                <i :class="feedback.inProgress ? 'fa-spinner fa-spin' : 'fa-chevron-right'" class="fa-solid" aria-hidden="true"></i>
                {{ m.hub_managed_steps_next }}
              </button>
            </div>
          </div>
        </div>

        <div v-else-if="feedback.currentStep === 1" class="grid grid-cols-6 gap-6 md:col-span-2">
          <div class="col-span-6 flex flex-col lg:col-span-4">
            <p class="font-p mb-2 hidden text-sm text-gray-500 md:block">{{ stepsTitle() }}</p>
            <h2 class="font-h2 mb-6">{{ m.hub_managed_step_2_title }}</h2>
            <p id="subdomain-description" class="font-p mb-2 text-sm">{{ m.hub_managed_step_2_subdomain_description }}</p>
            <input
              id="subdomain"
              v-model="submitData.subdomain"
              aria-labelledby="subdomain-description"
              type="text"
              pattern="[a-z\d](?:[a-z\d\-]{0,53}[a-z\d])?"
              class="input-box mb-4 block w-full"
              :placeholder="m.hub_managed_step_2_subdomain_placeholder"
              maxlength="55"
              required
              data-step-field
              @blur="markInvalid"
            />
            <p id="hub-url-description" class="font-p mb-2 text-sm">{{ m.hub_managed_step_2_url_description }}</p>
            <input
              type="text"
              aria-labelledby="hub-url-description"
              class="input-box mb-8 block w-full"
              :value="
                submitData.subdomain ? subdomainToURL(submitData.subdomain) : `https://<${m.hub_managed_step_2_subdomain_placeholder}>.${hubManagedDomain}`
              "
              readonly
            />
            <div class="mt-auto">
              <p :class="{ hidden: !feedback.errorMessage }" class="mb-2 text-sm text-red-600">{{ feedback.errorMessage }}</p>
              <button type="submit" :disabled="feedback.inProgress" class="btn btn-hub w-full md:w-64" data-umami-event="hub-managed-step-2">
                <i :class="feedback.inProgress ? 'fa-spinner fa-spin' : 'fa-chevron-right'" class="fa-solid" aria-hidden="true"></i>
                {{ m.hub_managed_steps_next }}
              </button>
            </div>
          </div>
        </div>

        <div v-else-if="feedback.currentStep === 2" class="grid grid-cols-6 gap-6 md:col-span-2">
          <div class="col-span-6 flex flex-col lg:col-span-4">
            <p class="font-p mb-2 hidden text-sm text-gray-500 md:block">{{ stepsTitle() }}</p>
            <h2 class="font-h2 mb-6">{{ m.hub_managed_step_3_title }}</h2>
            <p id="quantity-description" class="font-p mb-2 text-sm">{{ m.hub_managed_step_3_quantity_description }}</p>
            <input
              id="quantity"
              v-model="submitData.quantity"
              aria-labelledby="quantity-description"
              type="number"
              min="1"
              max="10000"
              step="1"
              class="input-box mb-8 block w-full"
              :placeholder="m.hub_managed_step_3_quantity_placeholder"
              required
              data-step-field
              @blur="markInvalid"
            />
            <div class="mt-auto">
              <p :class="{ hidden: !feedback.errorMessage }" class="mb-2 text-sm text-red-600">{{ feedback.errorMessage }}</p>
              <button type="submit" :disabled="feedback.inProgress" class="btn btn-hub w-full md:w-64" data-umami-event="hub-managed-step-3">
                <i :class="feedback.inProgress ? 'fa-spinner fa-spin' : 'fa-chevron-right'" class="fa-solid" aria-hidden="true"></i>
                {{ m.hub_managed_steps_next }}
              </button>
            </div>
          </div>
        </div>

        <div v-else class="grid grid-cols-6 gap-6 md:col-span-2">
          <div class="col-span-6 flex flex-col lg:col-span-4">
            <p class="font-p mb-2 hidden text-sm text-gray-500 md:block">{{ stepsTitle() }}</p>
            <h2 class="font-h2 mb-6">{{ m.hub_managed_step_4_title }}</h2>
            <ul class="mb-6 space-y-2">
              <li class="flex justify-between gap-2">
                <span class="font-p text-sm text-gray-500">{{ m.hub_managed_step_4_email }}</span>
                <span class="font-p text-sm">{{ submitData.email }}</span>
              </li>
              <li class="flex justify-between gap-2">
                <span class="font-p text-sm text-gray-500">{{ m.hub_managed_step_4_url }}</span>
                <span class="font-p text-sm">{{ subdomainToURL(submitData.subdomain) }}</span>
              </li>
              <li class="flex justify-between gap-2">
                <span class="font-p text-sm text-gray-500">{{ m.hub_managed_step_4_quantity }}</span>
                <span class="font-p text-sm">{{ submitData.quantity }}</span>
              </li>
              <li class="flex justify-between gap-2">
                <label for="phone" class="font-p text-sm text-gray-500">{{ m.hub_managed_step_4_phone }}</label>
                <a v-if="submitData.phone == null" href="#" class="font-p text-link-hub text-sm" @click.prevent="submitData.phone = ''"
                  ><i class="fa-solid fa-plus-circle"></i> {{ m.hub_managed_step_4_phone_add }}</a
                >
                <input
                  v-else
                  id="phone"
                  v-model="submitData.phone"
                  type="tel"
                  pattern="\+?[\d\s]{6,}"
                  maxlength="30"
                  class="input-box w-full max-w-xs text-sm"
                  :placeholder="m.hub_managed_step_4_phone_placeholder"
                />
              </li>
              <li class="flex justify-between gap-2">
                <label for="message" class="font-p text-sm text-gray-500">{{ m.hub_managed_step_4_message }}</label>
                <a v-if="submitData.message == null" href="#" class="font-p text-link-hub text-sm" @click.prevent="submitData.message = ''"
                  ><i class="fa-solid fa-plus-circle"></i> {{ m.hub_managed_step_4_message_add }}</a
                >
                <textarea
                  v-else
                  id="message"
                  v-model="submitData.message"
                  rows="3"
                  maxlength="2000"
                  class="input-box w-full max-w-xs text-sm"
                  :placeholder="m.hub_managed_step_4_message_add_placeholder"
                ></textarea>
              </li>
            </ul>
            <p class="font-p mb-2 text-sm"><Checkbox v-model="acceptTerms" :label="m.accept_hub_managed_terms_and_privacy" /></p>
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
                :challenge-url="`${apiBaseUrl}/managed/challenge`"
                :worker-url="workerUrl"
                :strings="altchaStrings"
                @statechange="captchaState = $event"
                @verified="submitData.captcha = $event"
              />
            </div>
          </div>
        </div>
      </div>

      <div v-show="feedback.success" class="flex flex-col items-center justify-center gap-4 px-4 py-5 text-center md:min-h-110 md:p-6">
        <i class="fa-solid fa-check-circle text-7xl text-secondary"></i>
        <h3 class="font-h3">{{ m.hub_managed_success_title }}</h3>
        <p class="font-p">{{ m.hub_managed_success_description }}</p>
      </div>
    </section>

    <div v-show="!feedback.success" class="mt-8 text-center">
      <p class="font-p mb-4">{{ m.hub_managed_trial_info }}</p>
    </div>

    <dialog
      ref="lowQuantityDialog"
      class="m-0 h-full max-h-none w-full max-w-none overflow-y-auto bg-transparent p-0 backdrop:bg-gray-500/75"
      aria-labelledby="low-quantity-modal-title"
    >
      <div class="flex min-h-full items-end justify-center p-4 text-center md:items-center md:p-0">
        <div class="white-box relative overflow-hidden text-left md:my-8 md:w-full md:max-w-xl">
          <div class="p-4">
            <div class="md:flex md:items-start">
              <div class="shrink-0 text-center">
                <div class="fa-stack text-2xl text-hub/15 md:text-xl">
                  <i class="fa-solid fa-circle fa-stack-2x"></i>
                  <i class="fa-solid fa-lightbulb-on fa-stack-1x text-hub"></i>
                </div>
              </div>
              <div class="mt-3 text-center md:mt-0 md:ml-4 md:text-left">
                <h3 id="low-quantity-modal-title" class="mb-4 font-headline text-xl leading-relaxed md:text-2xl">{{ m.hub_managed_low_quantity_title }}</h3>
                <p class="font-p mb-4">{{ m.hub_managed_low_quantity_description }}</p>
                <p v-if="Number(submitData.quantity) === 1" class="font-p mb-4">{{ m.hub_managed_low_quantity_description_1 }}</p>
                <p v-if="Number(submitData.quantity) === 2" class="font-p mb-4" v-html="m.hub_managed_low_quantity_description_2"></p>
              </div>
            </div>
          </div>
          <div class="border-t border-hub p-4 md:flex md:flex-row-reverse md:items-center">
            <a :href="downloadsUrl" role="button" class="btn btn-hub mb-4 w-full shrink-0 md:mb-0 md:ml-3 md:w-auto">{{ m.hub_managed_low_quantity_submit }}</a>
            <button type="button" class="btn btn-outline-gray-500 w-full shrink-0 md:w-auto" @click="lowQuantityDialog?.close()">{{ m.modal_cancel }}</button>
          </div>
        </div>
      </div>
    </dialog>
  </form>
</template>
