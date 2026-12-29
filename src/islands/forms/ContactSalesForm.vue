<script setup lang="ts">
import { reactive, ref, useTemplateRef } from 'vue';
import Captcha from '@/islands/shared/Captcha.vue';
import Checkbox from '@/islands/shared/Checkbox.vue';
import type { AltchaMessages } from '@/islands/shared/altcha-strings';
import { useApiForm } from './useApiForm';
import { markInvalid } from '@/islands/shared/form-validity';

const props = defineProps<{
  apiBaseUrl: string;
  lang: string;
  m: Record<string, string>;
  altchaStrings: AltchaMessages;
}>();

const form = useTemplateRef<HTMLFormElement>('form');
const captcha = useTemplateRef<InstanceType<typeof Captcha>>('captcha');
const submitData = reactive({
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  website: '',
  topic: '',
  message: '',
  captcha: null as string | null,
  acceptNewsletter: false,
  language: props.lang,
  formType: 'contact-sales',
});
const { feedback, request } = useApiForm(form, `${props.apiBaseUrl}/connect/contact/request-contact`, submitData);
const acceptTerms = ref(false);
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
            <div class="col-span-2 md:col-span-1">
              <label for="firstName" class="mb-2 block text-sm font-medium text-gray-700"
                >{{ m.contact_sales_first_name }} <span class="text-red-500" aria-label="required">*</span></label
              >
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
              <label for="lastName" class="mb-2 block text-sm font-medium text-gray-700"
                >{{ m.contact_sales_last_name }} <span class="text-red-500" aria-label="required">*</span></label
              >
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
            <div class="col-span-2">
              <label for="email" class="mb-2 block text-sm font-medium text-gray-700"
                >{{ m.contact_sales_email }} <span class="text-red-500" aria-label="required">*</span></label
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
              <label for="phone" class="mb-2 block text-sm font-medium text-gray-700">{{ m.contact_sales_phone }}</label>
              <input
                id="phone"
                v-model="submitData.phone"
                type="tel"
                name="phone"
                class="input-box block w-full"
                maxlength="30"
                pattern="\+?[\d\s]{6,}"
                :placeholder="m.contact_sales_phone_placeholder"
              />
            </div>
            <div class="col-span-2">
              <label for="website" class="mb-2 block text-sm font-medium text-gray-700">{{ m.contact_sales_website }}</label>
              <input
                id="website"
                v-model="submitData.website"
                type="url"
                name="website"
                class="input-box block w-full"
                maxlength="200"
                placeholder="https://"
              />
            </div>
            <div class="col-span-2">
              <label for="topic" class="mb-2 block text-sm font-medium text-gray-700">{{ m.contact_sales_topic }}</label>
              <select id="topic" v-model="submitData.topic" name="topic" class="input-box block w-full">
                <option value="">{{ m.contact_sales_topic_placeholder }}</option>
                <option value="pricing">{{ m.contact_sales_topic_pricing }}</option>
                <option value="technical-integration">{{ m.contact_sales_topic_technical }}</option>
                <option value="compliance-security">{{ m.contact_sales_topic_compliance }}</option>
                <option value="other">{{ m.contact_sales_topic_other }}</option>
              </select>
            </div>
            <div class="col-span-2">
              <label for="message" class="mb-2 block text-sm font-medium text-gray-700">{{ m.contact_sales_message }}</label>
              <textarea
                id="message"
                v-model="submitData.message"
                name="message"
                rows="4"
                class="input-box block w-full"
                maxlength="2000"
                :placeholder="m.contact_sales_message_placeholder"
              ></textarea>
            </div>
            <div class="col-span-2">
              <p class="font-p mb-2 text-sm"><Checkbox v-model="acceptTerms" :label="m.accept_privacy" /></p>
              <p class="font-p mb-2 text-sm"><Checkbox v-model="submitData.acceptNewsletter" :label="m.accept_hub_newsletter_optional" /></p>
            </div>
            <div class="col-span-2">
              <div role="alert">
                <p v-if="feedback.errorMessage" class="mb-2 text-sm text-red-600">{{ feedback.errorMessage }}</p>
              </div>
              <button
                :disabled="!captcha?.ready || feedback.inProgress || !acceptTerms || captchaState === 'verifying'"
                type="submit"
                class="btn btn-primary w-full md:w-64"
                data-umami-event="contact-sales-form"
              >
                <i :class="feedback.inProgress ? 'fa-spinner fa-spin' : 'fa-paper-plane'" class="fa-solid" aria-hidden="true"></i>
                {{ m.contact_sales_submit }}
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
          <h3 class="font-h3">{{ m.contact_sales_success_title }}</h3>
          <p class="font-p">{{ m.contact_sales_success_message }}</p>
        </div>
      </section>
    </div>
  </form>
</template>
