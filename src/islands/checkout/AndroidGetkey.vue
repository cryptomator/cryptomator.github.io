<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue';
import Captcha from '@/islands/shared/Captcha.vue';
import Checkbox from '@/islands/shared/Checkbox.vue';
import type { AltchaMessages } from '@/islands/shared/altcha-strings';
import { useAndroidLicense, type LicenseConfig } from './license-checkout';
import { markInvalid } from '@/islands/shared/form-validity';

const props = defineProps<{
  lang: string;
  apiBaseUrl: string;
  config: Omit<LicenseConfig, 'apiBaseUrl'> & { priceId: string };
  m: Record<string, string>;
  successTitle: string;
  altchaStrings: AltchaMessages;
  workerUrl: string;
}>();

const form = useTemplateRef<HTMLFormElement>('form');
const captcha = useTemplateRef<InstanceType<typeof Captcha>>('captcha');
const { data, price, start, buy, discountPercent } = useAndroidLicense({ ...props.config, apiBaseUrl: props.apiBaseUrl }, form);
const acceptTerms = ref(false);
const captchaState = ref<string | null>(null);

function onSubmit() {
  buy(props.lang);
  captcha.value?.reset();
}

onMounted(start);
</script>

<template>
  <div class="white-box">
    <div class="border-b border-primary px-4 py-2 text-center">
      <h3 class="font-h3 text-lg">{{ m.android_getkey_title }}</h3>
    </div>

    <form v-show="!data.success" ref="form" class="px-4 py-8" @submit.prevent="onSubmit">
      <div class="mb-4">
        <p class="label-uppercase mb-2">
          {{ m.android_getkey_price }}
          <span v-if="price">(in {{ price.currencyCode }})</span>
        </p>
        <div class="input-box relative flex w-full items-center gap-2 lg:w-1/2">
          <span v-if="data.discountedPrice && price" class="text-gray-500 line-through decoration-red-600">{{ price.formattedAmount }}</span>
          <span>{{ data.discountedPrice ? data.discountedPrice.formattedAmount : price ? price.formattedAmount : '…' }}</span>
          <span v-if="data.discountedPrice && price" class="absolute top-0 left-0 z-10 -translate-2 -rotate-5 rounded-xs bg-red-600 px-1 text-xs text-white"
            >-{{ discountPercent(price.amount) }}%</span
          >
        </div>
      </div>
      <div class="mb-4">
        <label class="label-uppercase mb-2" for="getkey-email">{{ m.android_getkey_email }}</label>
        <input
          id="getkey-email"
          v-model="data.email"
          type="email"
          class="input-box w-full"
          :placeholder="m.android_getkey_email_placeholder"
          required
          @blur="markInvalid"
        />
      </div>
      <div class="mb-4">
        <label class="label-uppercase mb-2" for="getkey-email-confirm">{{ m.android_getkey_email_confirm }}</label>
        <input
          id="getkey-email-confirm"
          v-model="data.emailConfirm"
          type="email"
          class="input-box w-full"
          :placeholder="m.android_getkey_email_confirm_placeholder"
          required
          @blur="markInvalid"
        />
      </div>
      <div class="mt-8 text-center">
        <p class="font-p mb-4">{{ m.android_getkey_instruction }}</p>
        <p class="font-p mb-2"><Checkbox v-model="acceptTerms" :label="m.accept_terms_and_privacy" /></p>
        <p class="font-p mb-4"><Checkbox v-model="data.acceptNewsletter" :label="m.accept_newsletter_optional" /></p>
        <button
          :disabled="!captcha?.ready || data.inProgress || !acceptTerms || captchaState === 'verifying'"
          type="submit"
          class="btn btn-primary w-full md:w-64"
          data-umami-event="android-getkey-checkout"
        >
          <i :class="data.inProgress ? 'fa-spinner fa-spin' : 'fa-shopping-cart'" class="fa-solid" aria-hidden="true"></i> {{ m.android_getkey_checkout }}
        </button>
        <Captcha
          ref="captcha"
          :challenge-url="`${apiBaseUrl}/connect/newsletter/challenge`"
          :worker-url="workerUrl"
          :strings="altchaStrings"
          @statechange="captchaState = $event"
          @verified="data.captcha = $event"
        />
        <p :class="{ hidden: !data.errorMessage }" class="mt-2 text-sm text-red-600">{{ data.errorMessage }}</p>
      </div>
    </form>

    <div v-show="data.success" class="px-4 py-8">
      <h3 class="font-h3 mb-4" v-html="successTitle"></h3>
      <p class="font-p" v-html="m.android_getkey_success_description"></p>
    </div>
  </div>
</template>
