<script setup lang="ts">
import { reactive, ref, useTemplateRef } from 'vue';
import Captcha from '@/islands/shared/Captcha.vue';
import type { AltchaMessages } from '@/islands/shared/altcha-strings';
import { useApiForm } from './useApiForm';
import { markInvalid } from '@/islands/shared/form-validity';

const props = defineProps<{
  apiBaseUrl: string;
  m: Record<string, string>;
  altchaStrings: AltchaMessages;
}>();

const form = useTemplateRef<HTMLFormElement>('form');
const captcha = useTemplateRef<InstanceType<typeof Captcha>>('captcha');
const submitData = reactive({ name: '', email: '', po_number: '', product: '', reason: '', captcha: null as string | null });
const { feedback, request } = useApiForm(form, `${props.apiBaseUrl}/connect/contact/withdrawal`, submitData);
const captchaState = ref<string | null>(null);

function onSubmit() {
  request();
  captcha.value?.reset();
}
</script>

<template>
  <form ref="form" @submit.prevent="onSubmit">
    <div v-show="!feedback.success" class="grid grid-cols-1 items-start gap-6 md:grid-cols-3">
      <section class="white-box md:col-span-2">
        <div class="px-4 py-5 md:p-6">
          <div class="grid grid-cols-2 gap-6">
            <div class="col-span-2">
              <label for="name" class="mb-2 block text-sm font-medium text-gray-700"
                >{{ m.withdrawal_name }} <span class="text-red-500" aria-label="required">*</span></label
              >
              <input
                id="name"
                v-model="submitData.name"
                type="text"
                name="name"
                class="input-box block w-full"
                maxlength="100"
                required
                aria-required="true"
                @blur="markInvalid"
              />
            </div>
            <div class="col-span-2">
              <label for="email" class="mb-2 block text-sm font-medium text-gray-700"
                >{{ m.withdrawal_email }} <span class="text-red-500" aria-label="required">*</span></label
              >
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
            <div class="col-span-2">
              <label for="po_number" class="mb-2 block text-sm font-medium text-gray-700"
                >{{ m.withdrawal_po_number }} <span class="text-red-500" aria-label="required">*</span></label
              >
              <input
                id="po_number"
                v-model="submitData.po_number"
                type="text"
                name="po_number"
                class="input-box block w-full"
                maxlength="100"
                required
                aria-required="true"
                :placeholder="m.withdrawal_po_number_placeholder"
                @blur="markInvalid"
              />
            </div>
            <div class="col-span-2">
              <label for="product" class="mb-2 block text-sm font-medium text-gray-700"
                >{{ m.withdrawal_product }} <span class="text-red-500" aria-label="required">*</span></label
              >
              <select id="product" v-model="submitData.product" name="product" class="input-box block w-full" required aria-required="true" @blur="markInvalid">
                <option value="">{{ m.withdrawal_product_placeholder }}</option>
                <option value="DESKTOP">Cryptomator Desktop</option>
                <option value="ANDROID">Cryptomator Android</option>
                <option value="IOS">Cryptomator iOS</option>
                <option value="HUB">Cryptomator Hub</option>
              </select>
            </div>
            <div class="col-span-2">
              <label for="reason" class="mb-2 block text-sm font-medium text-gray-700">{{ m.withdrawal_reason }}</label>
              <textarea
                id="reason"
                v-model="submitData.reason"
                name="reason"
                rows="4"
                class="input-box block w-full"
                maxlength="2000"
                :placeholder="m.withdrawal_reason_placeholder"
              ></textarea>
            </div>
            <div class="col-span-2">
              <div role="alert">
                <p v-if="feedback.errorMessage" class="mb-2 text-sm text-red-600">{{ feedback.errorMessage }}</p>
              </div>
              <!-- Disabled until the widget is ready. Before hydration a native submit would put the fields in the URL, since the form has no action, and before the widget loads nothing intercepts the submit to solve the challenge. -->
              <button
                :disabled="!captcha?.ready || feedback.inProgress || captchaState === 'verifying'"
                type="submit"
                class="btn btn-primary w-full md:w-64"
                data-umami-event="withdrawal-form"
              >
                <i :class="feedback.inProgress ? 'fa-spinner fa-spin' : 'fa-paper-plane'" class="fa-solid" aria-hidden="true"></i>
                {{ m.withdrawal_submit }}
              </button>
              <Captcha
                ref="captcha"
                :challenge-url="`${apiBaseUrl}/connect/contact/challenge`"
                :strings="altchaStrings"
                @statechange="captchaState = $event"
                @verified="submitData.captcha = $event"
              />
            </div>
          </div>
        </div>
      </section>

      <aside class="white-box md:col-span-1">
        <div class="px-4 py-5 md:p-6">
          <slot name="sidebar" />
        </div>
      </aside>
    </div>

    <div role="status">
      <section v-if="feedback.success" class="white-box">
        <div class="flex flex-col items-center justify-center gap-4 px-4 py-5 text-center md:min-h-110 md:p-6">
          <i class="fa-solid fa-check-circle text-7xl text-secondary" aria-hidden="true"></i>
          <h3 class="font-h3">{{ m.withdrawal_success_title }}</h3>
          <p class="font-p">{{ m.withdrawal_success_message }}</p>
        </div>
      </section>
    </div>
  </form>
</template>
