<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue';
import Captcha from '@/islands/shared/Captcha.vue';
import Checkbox from '@/islands/shared/Checkbox.vue';
import type { AltchaMessages } from '@/islands/shared/altcha-strings';
import { useDesktopLicense, type LicenseConfig } from './license-checkout';
import { markInvalid } from '@/islands/shared/form-validity';

const props = defineProps<{
  lang: string;
  apiBaseUrl: string;
  config: Omit<LicenseConfig, 'apiBaseUrl'> & { priceIds: string[] };
  m: Record<string, string>;
  successTitle: string;
  altchaStrings: AltchaMessages;
  workerUrl: string;
}>();

const form = useTemplateRef<HTMLFormElement>('form');
const captcha = useTemplateRef<InstanceType<typeof Captcha>>('captcha');
const { data, order, start, buy, discountPercent } = useDesktopLicense({ ...props.config, apiBaseUrl: props.apiBaseUrl }, form);
const acceptTerms = ref(false);
const captchaState = ref<string | null>(null);

function onSubmit() {
  buy(props.lang);
  captcha.value?.reset();
}

onMounted(start);
</script>

<template>
  <div>
    <form v-show="!data.success" ref="form" @submit.prevent="onSubmit">
      <div class="flex flex-wrap md:flex-nowrap">
        <fieldset class="mb-4 w-full md:w-2/3 md:pr-3">
          <legend class="label-uppercase mb-2">
            {{ m.supporter_cert_funder_price }}
            <span v-if="order.prices[order.selectedPriceIndex]?.currencyCode">(in {{ order.prices[order.selectedPriceIndex].currencyCode }})</span>
          </legend>
          <div class="mb-2 grid grid-cols-3 gap-2">
            <label
              v-for="(price, index) in order.prices"
              :key="price.priceId"
              :class="order.selectedPriceIndex === index ? 'border-primary bg-primary text-white' : 'border-gray-300 hover:border-primary'"
              class="relative flex cursor-pointer items-center justify-center rounded-sm border px-3 py-2 focus:border-secondary focus:ring-0"
            >
              <input
                v-model="order.selectedPriceIndex"
                :value="index"
                type="radio"
                name="price-option"
                class="sr-only"
                :aria-labelledby="`price-option-${index}-label`"
              />
              <span :id="`price-option-${index}-label`">{{
                index === 0 && data.discountedPrice ? data.discountedPrice.formattedAmount : (price.formattedAmount ?? '…')
              }}</span>
              <span
                v-if="index === 0 && data.discountedPrice && price.amount"
                class="absolute top-0 left-0 z-10 -translate-2 -rotate-5 rounded-xs bg-red-600 px-1 text-xs text-white"
                >-{{ discountPercent(price.amount) }}%</span
              >
            </label>
          </div>
          <p class="text-xs text-gray-600">{{ m.supporter_cert_funder_price_help }}</p>
        </fieldset>
        <div class="mb-4 w-full md:w-1/3 md:pl-3">
          <label class="label-uppercase mb-2" for="funder-quantity">{{ m.supporter_cert_funder_quantity }}</label>
          <input
            id="funder-quantity"
            v-model="order.quantity"
            type="number"
            min="1"
            max="1000"
            step="1"
            class="input-box mb-2 w-full"
            placeholder="min. 1"
            required
            @blur="markInvalid"
          />
        </div>
      </div>
      <div class="mb-4">
        <label class="label-uppercase mb-2" for="funder-email">{{ m.supporter_cert_common_email }}</label>
        <input
          id="funder-email"
          v-model="data.email"
          type="email"
          class="input-box w-full"
          :placeholder="m.supporter_cert_common_email_placeholder"
          required
          @blur="markInvalid"
        />
      </div>
      <div class="mb-4">
        <label class="label-uppercase mb-2" for="funder-email-confirm">{{ m.supporter_cert_common_email_confirm }}</label>
        <input
          id="funder-email-confirm"
          v-model="data.emailConfirm"
          type="email"
          class="input-box w-full"
          :placeholder="m.supporter_cert_common_email_confirm_placeholder"
          required
          @blur="markInvalid"
        />
      </div>
      <div class="mt-8 text-center">
        <p class="font-p mb-4">{{ m.supporter_cert_funder_instruction }}</p>
        <p class="font-p mb-2"><Checkbox v-model="acceptTerms" :label="m.accept_terms_and_privacy" /></p>
        <p class="font-p mb-4"><Checkbox v-model="data.acceptNewsletter" :label="m.accept_newsletter_optional" /></p>
        <button
          :disabled="!captcha?.ready || data.inProgress || !acceptTerms || captchaState === 'verifying'"
          type="submit"
          class="btn btn-primary w-full md:w-64"
          data-umami-event="supporter-cert-funder-checkout"
        >
          <i :class="data.inProgress ? 'fa-spinner fa-spin' : 'fa-shopping-cart'" class="fa-solid" aria-hidden="true"></i>
          {{ m.supporter_cert_funder_checkout }}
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

    <div v-show="data.success">
      <h3 class="font-h3 mb-4" v-html="successTitle"></h3>
      <p class="font-p" v-html="m.supporter_cert_funder_success_description"></p>
    </div>
  </div>
</template>
