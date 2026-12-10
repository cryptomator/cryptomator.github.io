<script setup lang="ts">
import { reactive, ref, useTemplateRef } from 'vue';
import { postForm } from '@/client/api';
import { loadScript } from '@/client/load-script';
import Captcha from '@/islands/shared/Captcha.vue';
import Checkbox from '@/islands/shared/Checkbox.vue';
import type { AltchaMessages } from '@/islands/shared/altcha-strings';

interface StripeCard {
  mount(element: HTMLElement): void;
  on(event: 'ready', handler: () => void): void;
  on(event: 'change', handler: (event: { complete: boolean; error?: { message: string } }) => void): void;
  focus(): void;
}

interface Stripe {
  elements(options: { locale: string }): { create(type: 'card', options: Record<string, unknown>): StripeCard };
  confirmCardPayment(
    clientSecret: string,
    data: { payment_method: { card: StripeCard } },
  ): Promise<{ error?: { message: string }; paymentIntent?: { status: string } }>;
}

const props = defineProps<{
  lang: string;
  apiBaseUrl: string;
  stripePk: string;
  m: Record<string, string>;
  successMessage: string;
  altchaStrings: AltchaMessages;
  workerUrl: string;
}>();

const oneTimeCaptcha = useTemplateRef<InstanceType<typeof Captcha>>('oneTimeCaptcha');
const recurringCaptcha = useTemplateRef<InstanceType<typeof Captcha>>('recurringCaptcha');
const cardElement = useTemplateRef<HTMLElement>('cardElement');
const amount = ref<number | string>(30);
const currency = ref('EUR');
const frequency = ref<'once' | 'recurring'>('once');
const acceptTerms = ref(false);
const oneTime = reactive({
  validCardNum: false,
  captcha: null as string | null,
  errorMessage: '',
  inProgress: false,
  success: false,
  captchaState: null as string | null,
});
const recurring = reactive({ captcha: null as string | null, errorMessage: '', inProgress: false, captchaState: null as string | null });
const stripeLoading = ref(false);
const cardReady = ref(false);
let stripe: Promise<Stripe> | undefined;
let card: Promise<StripeCard> | undefined;

/** Loads Stripe on the first focus of the card field and swaps the placeholder for Stripe's validating card field. */
function initStripeField() {
  if (stripe) {
    return;
  }
  stripeLoading.value = true;
  oneTime.errorMessage = '';
  stripe = loadScript('https://js.stripe.com/clover/stripe.js').then(() => (window as unknown as { Stripe: (key: string) => Stripe }).Stripe(props.stripePk));
  card = stripe.then((stripe) => {
    const card = stripe
      .elements({ locale: props.lang })
      .create('card', { style: { base: { fontFamily: 'Open Sans, sans-serif', fontSize: '16px', lineHeight: '1.5' } } });
    card.mount(cardElement.value!);
    card.on('ready', () => {
      cardReady.value = true;
      card.focus();
    });
    card.on('change', (event) => {
      oneTime.validCardNum = event.complete;
      oneTime.errorMessage = event.error ? event.error.message : '';
    });
    return card;
  });
  // a failed load frees the placeholder again, so focusing it retries
  card.catch(() => {
    stripe = card = undefined;
    stripeLoading.value = false;
    oneTime.errorMessage = 'Loading the card form failed. Please try again.';
  });
}

function charge() {
  oneTime.inProgress = true;
  oneTime.errorMessage = '';
  oneTime.success = false;
  const preparedPayment = postForm<{ client_secret: string }>(
    `${props.apiBaseUrl}/donations/stripe/payments/prepare`,
    { currency: currency.value, amount: amount.value, captcha: oneTime.captcha },
    { response: 'json' },
  );
  Promise.all([stripe!, card!, preparedPayment])
    .then(([stripe, card, payment]) =>
      stripe.confirmCardPayment(payment.client_secret, { payment_method: { card } }).then((result) => {
        if (result.error) {
          console.warn('Stripe payment failed with error', result.error);
          oneTime.success = false;
          oneTime.errorMessage = result.error.message;
          oneTime.inProgress = false;
        } else if (result.paymentIntent?.status === 'succeeded') {
          oneTime.success = true;
          oneTime.errorMessage = '';
          oneTime.inProgress = false;
        }
      }),
    )
    .catch((error) => {
      oneTime.errorMessage = error.message || 'Payment failed.';
      oneTime.inProgress = false;
    });
  oneTimeCaptcha.value?.reset();
}

function checkoutRecurring() {
  recurring.inProgress = true;
  recurring.errorMessage = '';
  const successUrl = new URL('thanks', location.href).href;
  postForm<{ url: string }>(
    `${props.apiBaseUrl}/donations/stripe/subscriptions/checkout`,
    { amount: parseInt(String(amount.value)), currency: currency.value, successUrl, cancelUrl: location.href, locale: props.lang, captcha: recurring.captcha },
    { response: 'json' },
  ).then(
    (response) => {
      // redirect to Stripe Checkout
      location.href = response.url;
    },
    (error) => {
      console.error('Failed to create checkout session:', error);
      recurring.errorMessage = error.message || 'Failed to create checkout session';
      recurring.inProgress = false;
    },
  );
  recurringCaptcha.value?.reset();
}
</script>

<template>
  <div>
    <div v-show="!oneTime.success">
      <div class="flex flex-wrap md:flex-nowrap">
        <div class="mb-4 w-full md:w-1/2 md:pr-3">
          <label class="label-uppercase mb-2" for="donate-amount">{{ m.donate_creditcard_amount }}</label>
          <div class="flex items-center rounded-sm bg-gray-300">
            <div class="relative w-16 shrink-0 text-gray-700">
              <select
                v-model="currency"
                :aria-label="m.donate_creditcard_currency"
                class="w-full rounded-l border-gray-300 bg-gray-300 focus:border-secondary focus:ring-0"
              >
                <option value="EUR">€</option>
                <option value="USD">$</option>
              </select>
            </div>
            <input
              id="donate-amount"
              v-model="amount"
              type="number"
              min="1"
              step="1"
              class="input-box min-w-0 grow rounded-none text-right"
              :placeholder="m.donate_creditcard_amount_placeholder"
              required
            />
            <div class="shrink-0 px-3 text-gray-700">{{ m.donate_creditcard_amount_suffix }}</div>
          </div>
        </div>

        <div class="mb-4 w-full md:w-1/2 md:pl-3">
          <p id="donate-frequency" class="label-uppercase mb-2">{{ m.donate_creditcard_frequency }}</p>
          <div class="flex" role="group" aria-labelledby="donate-frequency">
            <button
              v-for="(option, index) in ['once', 'recurring'] as const"
              :key="option"
              type="button"
              class="w-1/2 border border-gray-300 bg-gray-300 py-2 text-gray-700 hover:border-gray-400 hover:bg-gray-400 focus:border-secondary focus:bg-gray-400"
              :class="[index === 0 ? 'rounded-l' : 'rounded-r', { 'border-gray-400 bg-gray-400 font-medium text-gray-800': frequency === option }]"
              :aria-pressed="frequency === option"
              @click="frequency = option"
            >
              <i v-if="frequency === option" class="fa-solid fa-check"></i>
              {{ m[`donate_creditcard_frequency_${option}`] }}
            </button>
          </div>
        </div>
      </div>

      <form v-show="frequency === 'once'" @submit.prevent="charge">
        <div class="mb-4">
          <label class="label-uppercase mb-2" for="donate-card-number">{{ m.donate_creditcard_number }}</label>
          <div>
            <input
              v-show="!cardReady"
              id="donate-card-number"
              type="text"
              class="input-box w-full"
              :placeholder="stripeLoading ? m.donate_creditcard_once_loading : undefined"
              :disabled="stripeLoading"
              @focus="initStripeField"
            />
            <div v-show="cardReady" ref="cardElement"></div>
          </div>
        </div>

        <div class="mt-8 text-center">
          <p class="font-p mb-4" v-html="m.donate_creditcard_once_instruction"></p>
          <p class="font-p mb-4"><Checkbox v-model="acceptTerms" :label="m.accept_privacy" /></p>
          <button
            :disabled="!oneTimeCaptcha?.ready || oneTime.inProgress || !oneTime.validCardNum || !acceptTerms || oneTime.captchaState === 'verifying'"
            type="submit"
            class="btn btn-primary w-full md:w-64"
            data-umami-event="donate-creditcard-onetime-checkout"
          >
            <i :class="oneTime.inProgress ? 'fa-spinner fa-spin' : 'fa-credit-card'" class="fa-solid" aria-hidden="true"></i>
            {{ m.donate_creditcard_once_paynow }}
          </button>
          <Captcha
            ref="oneTimeCaptcha"
            :challenge-url="`${apiBaseUrl}/donations/stripe/payments/challenge`"
            :worker-url="workerUrl"
            :strings="altchaStrings"
            @statechange="oneTime.captchaState = $event"
            @verified="oneTime.captcha = $event"
          />
          <p class="mt-2 text-sm text-red-600">{{ oneTime.errorMessage }}</p>
        </div>
      </form>

      <form v-show="frequency === 'recurring'" class="text-center" @submit.prevent="checkoutRecurring">
        <p class="font-p mb-4" v-html="m.donate_creditcard_recurring_instruction"></p>
        <p class="font-p mb-4"><Checkbox v-model="acceptTerms" :label="m.accept_privacy" /></p>
        <button
          type="submit"
          class="btn btn-primary w-full md:w-64"
          data-umami-event="donate-creditcard-recurring-checkout"
          :disabled="!recurringCaptcha?.ready || !acceptTerms || recurring.inProgress || recurring.captchaState === 'verifying'"
        >
          <i :class="recurring.inProgress ? 'fa-spinner fa-spin' : 'fa-external-link'" class="fa-solid" aria-hidden="true"></i>
          {{ m.donate_creditcard_recurring_calltoaction }}
        </button>
        <Captcha
          ref="recurringCaptcha"
          :challenge-url="`${apiBaseUrl}/donations/stripe/subscriptions/challenge`"
          :worker-url="workerUrl"
          :strings="altchaStrings"
          @statechange="recurring.captchaState = $event"
          @verified="recurring.captcha = $event"
        />
        <p class="mt-2 text-sm text-red-600">{{ recurring.errorMessage }}</p>
      </form>
    </div>

    <div v-show="oneTime.success">
      <p class="text-center text-lg" v-html="successMessage"></p>
    </div>
  </div>
</template>
