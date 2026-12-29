<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch, type Ref } from 'vue';
import Captcha from '@/islands/shared/Captcha.vue';
import Checkbox from '@/islands/shared/Checkbox.vue';
import type { AltchaMessages } from '@/islands/shared/altcha-strings';
import HubLicenseBlock from './HubLicenseBlock.vue';
import { useHubSubscription, type HubBillingConfig } from './useHubSubscription';
import { markInvalid } from '@/islands/shared/form-validity';

const props = defineProps<{
  lang: string;
  pageTitle: string;
  config: HubBillingConfig;
  m: Record<string, string>;
  altchaStrings: AltchaMessages;
  euCountries: { code: string; name: string }[];
  contactSalesUrl: string;
}>();

const form = useTemplateRef<HTMLFormElement>('form');
const sessionCaptcha = useTemplateRef<InstanceType<typeof Captcha>>('sessionCaptcha');
const cardCaptcha = useTemplateRef<InstanceType<typeof Captcha>>('cardCaptcha');
const invoiceCaptcha = useTemplateRef<InstanceType<typeof Captcha>>('invoiceCaptcha');
const restartDialog = useTemplateRef<HTMLDialogElement>('restartDialog');
const cancelDialog = useTemplateRef<HTMLDialogElement>('cancelDialog');
const changeSeatsDialog = useTemplateRef<HTMLDialogElement>('changeSeatsDialog');
const invoiceDialog = useTemplateRef<HTMLDialogElement>('invoiceDialog');
const invoiceBuyButton = useTemplateRef<HTMLButtonElement>('invoiceBuyButton');

const hub = useHubSubscription(props.config, { form, cardCaptcha, invoiceCaptcha });
const { data } = hub;
const acceptTerms = ref(false);
const captchaState = ref<string | null>(null);
const audience = ref<'business' | 'consumer'>('business');
const planPrice = computed(() => (data.billingInterval === 'monthly' ? data.monthlyPlanPrice : data.yearlyPlanPrice));
const invoicePreview = computed(() => data.changeSeatsModal.invoicePreview);

const money = (amount: number | string | null | undefined, currency: string | undefined) =>
  currency ? Number(amount).toLocaleString(props.lang, { style: 'currency', currency }) : '';
const day = (iso: string) => new Date(iso).toLocaleDateString(props.lang);

function onSubmit() {
  if (data.state === 'NEW_CUSTOMER' && data.paymentMethod === 'card') {
    hub.checkout(props.lang);
  } else if (data.state === 'CREATE_SESSION') {
    hub.createSession();
    sessionCaptcha.value?.reset();
  }
}

function onLookupCaptchaVerified(payload: string) {
  data.captcha = payload;
  hub.lookupCustomer();
}

function onInvoiceCaptchaStateChange(state: string) {
  captchaState.value = state;
  if (state === 'error') {
    hub.onInvoiceCaptchaFailed();
  }
}

function onInvoiceCaptchaVerified(payload: string) {
  data.invoiceCaptcha = payload;
  hub.onInvoiceCaptchaVerified();
}

function onInvoiceDialogEnter(event: KeyboardEvent) {
  const target = event.target as HTMLElement;
  if (['INPUT', 'SELECT'].includes(target.tagName)) {
    event.preventDefault();
    invoiceBuyButton.value?.click();
  }
}

function selectInvoicePayment() {
  data.paymentMethod = 'invoice';
  data.billingInterval = 'yearly';
}

function toggleBillingInterval() {
  if (data.paymentMethod !== 'invoice') {
    data.billingInterval = data.billingInterval === 'monthly' ? 'yearly' : 'monthly';
  }
}

/** Shows a dialog modally while its flag is set, without an earlier action's error; the flag may flip before the dialog renders. */
function syncDialog(dialog: Readonly<Ref<HTMLDialogElement | null>>, isOpen: () => boolean) {
  watch(
    [isOpen, dialog],
    ([open, element]) => {
      if (element && open && !element.open) {
        data.errorMessage = '';
        element.showModal();
      } else if (element && !open && element.open) {
        element.close();
      }
    },
    { flush: 'post' },
  );
}
syncDialog(restartDialog, () => data.restartModal.open);
syncDialog(cancelDialog, () => data.cancelModal.open);
syncDialog(changeSeatsDialog, () => data.changeSeatsModal.open);
syncDialog(invoiceDialog, () => data.invoiceCheckoutModal.open);

/** A request in progress cannot be abandoned by closing its dialog. */
function holdDialogWhileInProgress(event: Event) {
  if (data.inProgress) {
    event.preventDefault();
  }
}

function holdEscapeWhileInProgress(event: KeyboardEvent) {
  if (event.key === 'Escape' && data.inProgress && document.querySelector('dialog[open]')) {
    event.preventDefault();
  }
}

onMounted(() => {
  document.addEventListener('keydown', holdEscapeWhileInProgress, true);
  hub.start(new URLSearchParams(location.search));
});

onBeforeUnmount(() => document.removeEventListener('keydown', holdEscapeWhileInProgress, true));
</script>

<template>
  <form ref="form" @submit.prevent="onSubmit">
    <div v-if="data.state === 'MISSING_PARAMS'" class="mx-auto max-w-xl text-center">
      <h3 class="mb-4 font-headline text-xl leading-relaxed md:text-2xl">{{ m.hub_billing_generic_title }}</h3>
      <p class="font-p mb-4">
        <i class="fa-solid fa-info-circle"></i>
        {{ m.hub_billing_missingparams_description }}
      </p>
    </div>

    <div v-else-if="data.state === 'LOADING'" class="mx-auto max-w-xl text-center">
      <h3 class="mb-4 font-headline text-xl leading-relaxed md:text-2xl">{{ m.hub_billing_generic_title }}</h3>
      <p class="font-p mb-4">
        <i class="fa-solid fa-spinner fa-spin"></i>
        {{ m.hub_billing_loading_description }}
      </p>
    </div>

    <div v-else-if="data.state === 'CREATE_SESSION'" class="mx-auto max-w-xl text-center">
      <h3 class="mb-4 font-headline text-xl leading-relaxed md:text-2xl">{{ m.hub_billing_generic_title }}</h3>
      <div v-if="!data.lookupDone">
        <p class="font-p mb-4">
          <i class="fa-solid fa-spinner fa-spin"></i>
          {{ m.hub_billing_createsession_description }}
        </p>
        <!-- The challenge solves itself on load, so the widget stays hidden behind the spinner above. It shows only on
             error, so the customer sees altcha's own message. -->
        <div v-show="captchaState === 'error'">
          <Captcha
            :challenge-url="`${config.apiBaseUrl}/billing/customers/challenge`"
            :strings="altchaStrings"
            auto="onload"
            @statechange="captchaState = $event"
            @verified="onLookupCaptchaVerified"
          />
        </div>
        <p :class="{ hidden: !data.errorMessage }" class="mt-2 text-sm text-red-600">{{ data.errorMessage }}</p>
      </div>
      <div v-else>
        <div v-if="!data.needsEmail">
          <p class="font-p mb-4">
            <i class="fa-solid fa-envelope"></i>
            {{ m.hub_billing_createsession_found_description }}
            <span class="font-medium whitespace-nowrap">{{ data.redactedEmail }}</span>
          </p>
          <button :disabled="!sessionCaptcha?.ready || data.inProgress || captchaState === 'verifying'" type="submit" class="btn btn-hub w-full md:w-64">
            <i :class="data.inProgress ? 'fa-spinner fa-spin' : 'fa-paper-plane'" class="fa-solid" aria-hidden="true"></i>
            {{ m.hub_billing_createsession_submit }}
          </button>
        </div>
        <div v-else>
          <p class="font-p mb-4">
            <i class="fa-solid fa-envelope"></i>
            {{ m.hub_billing_createsession_email_description }}
          </p>
          <div class="mb-4 flex items-center justify-center rounded-sm bg-gray-300">
            <input
              v-model="data.email"
              required
              type="email"
              class="grow rounded-l border-gray-300 focus:border-secondary focus:ring-0"
              :placeholder="m.hub_billing_createsession_email_placeholder"
              :aria-label="m.hub_billing_createsession_email_placeholder"
            />
            <button
              :disabled="!sessionCaptcha?.ready || data.inProgress || captchaState === 'verifying'"
              type="submit"
              class="btn btn-hub flex shrink-0 items-center gap-1 rounded-l-none px-4"
            >
              <i :class="data.inProgress ? 'fa-spinner fa-spin' : 'fa-paper-plane'" class="fa-solid" aria-hidden="true"></i>
              {{ m.hub_billing_createsession_submit }}
            </button>
          </div>
        </div>
        <Captcha
          ref="sessionCaptcha"
          :challenge-url="`${config.apiBaseUrl}/billing/session/challenge`"
          :strings="altchaStrings"
          @statechange="captchaState = $event"
          @verified="data.captcha = $event"
        />
        <p :class="{ hidden: !data.errorMessage }" class="mt-2 text-sm text-red-600">{{ data.errorMessage }}</p>
      </div>
    </div>

    <div v-else-if="data.state === 'CREATE_SESSION_SUCCESS'" class="mx-auto max-w-xl text-center">
      <h3 class="mb-4 font-headline text-xl leading-relaxed md:text-2xl">{{ m.hub_billing_generic_title }}</h3>
      <p class="font-p mb-4">
        <i class="fa-solid fa-envelope"></i>
        {{ m.hub_billing_createsession_success_description }}
      </p>
    </div>

    <div v-else-if="data.state === 'LINK_EXPIRED'" class="mx-auto max-w-xl text-center">
      <h3 class="mb-4 font-headline text-xl leading-relaxed md:text-2xl">{{ m.hub_billing_generic_title }}</h3>
      <p class="font-p mb-4">
        <i class="fa-solid fa-link-slash"></i>
        {{ m.hub_billing_linkexpired_description }}
      </p>
    </div>

    <div v-else-if="data.state === 'LOAD_FAILED'" class="mx-auto max-w-xl text-center">
      <h3 class="mb-4 font-headline text-xl leading-relaxed md:text-2xl">{{ m.hub_billing_generic_title }}</h3>
      <p class="font-p mb-4">
        <i class="fa-solid fa-exclamation-triangle text-yellow-500"></i>
        {{ m.hub_billing_loadfailed_description }}
      </p>
      <p class="mb-4 text-sm text-red-600">{{ data.errorMessage }}</p>
      <a :href="contactSalesUrl" role="button" class="btn btn-outline-hub px-8"><i class="fa-solid fa-envelope"></i> {{ m.hub_contact_us_button }}</a>
    </div>

    <div v-else-if="data.state === 'EXISTING_CUSTOMER' && data.details">
      <header class="mb-6">
        <h1 class="font-h1">{{ pageTitle }}</h1>
      </header>
      <dl class="mb-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div class="white-box p-4">
          <dt class="label-uppercase mb-2">{{ m.hub_billing_manage_status_title }}</dt>
          <dd>
            <p v-if="data.details.status === 'ACTIVE'" class="text-2xl font-bold md:text-3xl lg:text-4xl">
              {{ m.hub_billing_manage_status_active }}
              <i class="fa-solid fa-check text-primary"></i>
            </p>
            <p v-if="data.details.status === 'TRIAL'" class="text-2xl font-bold md:text-3xl lg:text-4xl">
              {{ m.hub_billing_manage_status_trialing }}
              <i class="fa-solid fa-check text-primary"></i>
            </p>
            <p v-if="data.details.status === 'PAUSED' && !data.details.pauseScheduled" class="text-2xl font-bold md:text-3xl lg:text-4xl">
              {{ m.hub_billing_manage_status_paused }}
              <i class="fa-solid fa-pause text-yellow-500"></i>
            </p>
            <p v-if="data.details.pauseScheduled" class="text-2xl font-bold md:text-3xl lg:text-4xl">
              {{ m.hub_billing_manage_status_pause_scheduled }}
              <i class="fa-solid fa-pause text-yellow-500"></i>
            </p>
            <p v-if="data.details.status === 'CANCELLED'" class="text-2xl font-bold md:text-3xl lg:text-4xl">
              {{ m.hub_billing_manage_status_cancelled }}
              <i class="fa-solid fa-times text-red-600"></i>
            </p>
            <p class="mt-1 text-xs text-gray-600">{{ m.hub_billing_manage_status_quantity_description }}: {{ data.details.seats }}</p>
            <p v-if="data.terms?.self_service !== false && data.details.status !== 'CANCELLED'" class="mt-2">
              <!-- Paddle Classic refuses every seat change while a pause is scheduled -->
              <button
                type="button"
                :disabled="(data.details.processor === 'PADDLE_CLASSIC' && data.details.pauseScheduled) || data.inProgress"
                class="text-btn text-xs text-hub"
                @click="hub.openChangeSeatsModal()"
              >
                <i class="fa-solid fa-arrows-v"></i>
                {{ m.hub_billing_manage_status_quantity_action }}
              </button>
            </p>
            <p v-else-if="data.terms?.self_service === false" class="mt-2 text-xs text-gray-600">
              {{ m.hub_billing_contractbilling_description }}
              <a href="mailto:hub@cryptomator.org" class="text-link-hub"><i class="fa-solid fa-envelope"></i> {{ m.hub_contact_us_button }}</a>
            </p>
          </dd>
        </div>
        <div class="white-box p-4">
          <dt class="label-uppercase mb-2">
            {{ data.details.status === 'CANCELLED' ? m.hub_billing_manage_access_ends_title : m.hub_billing_manage_next_payment_title }}
          </dt>
          <dd>
            <p class="text-2xl font-bold md:text-3xl lg:text-4xl">{{ day(data.details.current_period_end) }}</p>
            <p v-if="data.details.status === 'CANCELLED'" class="mt-1 text-xs text-gray-600">
              {{ data.terms?.managed ? m.hub_billing_manage_access_ends_data_deletion_description : m.hub_billing_manage_access_ends_no_renewal_description }}
            </p>
            <p v-else-if="!data.details.pauseScheduled" class="mt-1 text-xs text-gray-600">{{ m.hub_billing_manage_next_payment_date_description }}</p>
            <p v-else class="mt-1 text-xs text-gray-600">{{ m.hub_billing_manage_next_payment_pause_date_description }}</p>
            <p v-if="data.details.processor !== 'ESPOCRM' && data.details.status !== 'CANCELLED'" class="mt-2 flex flex-wrap gap-x-4 gap-y-2">
              <button
                v-if="data.details.status === 'PAUSED' && (data.details.processor === 'PADDLE_CLASSIC' || data.details.pauseScheduled)"
                type="button"
                :disabled="data.inProgress"
                class="text-btn text-xs text-hub"
                @click="data.restartModal.open = true"
              >
                <i class="fa-solid fa-play"></i>
                {{ m.hub_billing_manage_next_payment_restart_action }}
              </button>
              <button type="button" :disabled="data.inProgress" class="text-btn text-xs text-hub" @click="data.cancelModal.open = true">
                <i class="fa-solid fa-times"></i>
                {{ m.hub_billing_manage_next_payment_cancel_action }}
              </button>
            </p>
            <p
              v-if="data.details.processor === 'PADDLE' && data.details.status === 'PAUSED' && !data.details.pauseScheduled"
              class="mt-2 text-xs text-gray-600"
            >
              {{ m.hub_billing_manage_next_payment_paused_description }}
              <a href="mailto:hub@cryptomator.org" class="text-link-hub"><i class="fa-solid fa-envelope"></i> {{ m.hub_contact_us_button }}</a>
            </p>
          </dd>
        </div>
        <div class="white-box p-4">
          <dt class="label-uppercase mb-2">{{ m.hub_billing_manage_payment_info_title }}</dt>
          <dd>
            <p v-if="data.details.processor !== 'ESPOCRM'" class="text-2xl font-bold md:text-3xl lg:text-4xl">{{ m.hub_billing_manage_payment_info_card }}</p>
            <p v-else class="text-2xl font-bold md:text-3xl lg:text-4xl">{{ m.hub_billing_manage_payment_info_invoice }}</p>
            <p v-if="data.details.processor !== 'ESPOCRM' && data.details.status !== 'CANCELLED'" class="mt-2">
              <button type="button" :disabled="data.inProgress" class="text-btn text-xs text-hub" @click="hub.updatePaymentMethod(lang)">
                <i class="fa-solid fa-external-link"></i>
                {{ m.hub_billing_manage_payment_info_update_action }}
              </button>
            </p>
          </dd>
        </div>
      </dl>
      <p :class="{ hidden: !data.errorMessage }" class="mb-4 text-sm text-red-600">{{ data.errorMessage }}</p>
      <HubLicenseBlock
        v-if="data.session"
        :token="data.token"
        :return-url="data.returnUrl"
        :needs-token-refresh="data.needsTokenRefresh"
        :in-progress="data.inProgress"
        :m="m"
        @retry="hub.retryLicense()"
        @transfer="hub.transferTokenToHub()"
      />
      <p v-if="data.billingLinkMissing" class="font-p mt-4 mb-4">
        <i class="fa-solid fa-info-circle"></i>
        {{ m.hub_billing_manage_license_key_seats_delayed_description }}
      </p>

      <dialog
        ref="restartDialog"
        class="m-0 h-full max-h-none w-full max-w-none overflow-y-auto bg-transparent p-0 backdrop:bg-gray-500/75"
        aria-labelledby="restart-modal-title"
        @cancel="holdDialogWhileInProgress"
        @close="data.restartModal.open = false"
      >
        <div class="flex min-h-full items-end justify-center p-4 text-center md:items-center md:p-0">
          <div class="white-box relative overflow-hidden text-left md:my-8 md:w-full md:max-w-lg">
            <div class="p-4">
              <div class="md:flex md:items-start">
                <div class="shrink-0 text-center">
                  <div class="fa-stack text-2xl text-hub/15 md:text-xl">
                    <i class="fa-solid fa-circle fa-stack-2x"></i>
                    <i class="fa-solid fa-play fa-stack-1x text-hub"></i>
                  </div>
                </div>
                <div class="mt-3 text-center md:mt-0 md:ml-4 md:text-left">
                  <h3 id="restart-modal-title" class="mb-4 font-headline text-xl leading-relaxed md:text-2xl">
                    {{ m.hub_billing_manage_restart_subscription_title }}
                  </h3>
                  <p v-if="!data.details.pauseScheduled" class="font-p mb-4">
                    <i class="fa-solid fa-exclamation-triangle text-yellow-500"></i>
                    {{ m.hub_billing_manage_restart_subscription_warning }}
                  </p>
                  <p v-else class="font-p mb-4">
                    <i class="fa-solid fa-info-circle text-hub"></i>
                    {{ m.hub_billing_manage_restart_subscription_scheduled_pause_description }}
                  </p>
                </div>
              </div>
            </div>
            <div class="border-t border-hub p-4 md:flex md:flex-row-reverse md:items-center">
              <button :disabled="data.inProgress" type="button" class="btn btn-hub mb-4 w-full shrink-0 md:mb-0 md:ml-3 md:w-auto" @click="hub.restart()">
                <i :class="data.inProgress ? 'fa-spinner fa-spin' : 'fa-check'" class="fa-solid" aria-hidden="true"></i>
                {{ m.hub_billing_manage_modal_confirm }}
              </button>
              <button
                :disabled="data.inProgress"
                type="button"
                class="btn btn-outline-gray-500 w-full shrink-0 md:w-auto"
                @click="data.restartModal.open = false"
              >
                {{ m.modal_cancel }}
              </button>
              <p v-if="data.errorMessage" class="mt-4 text-center text-sm text-red-600 md:mt-0 md:mr-3 md:text-left">{{ data.errorMessage }}</p>
            </div>
          </div>
        </div>
      </dialog>

      <dialog
        ref="cancelDialog"
        class="m-0 h-full max-h-none w-full max-w-none overflow-y-auto bg-transparent p-0 backdrop:bg-gray-500/75"
        aria-labelledby="cancel-modal-title"
        @cancel="holdDialogWhileInProgress"
        @close="data.cancelModal.open = false"
      >
        <div class="flex min-h-full items-end justify-center p-4 text-center md:items-center md:p-0">
          <div class="white-box relative overflow-hidden text-left md:my-8 md:w-full md:max-w-lg">
            <div class="p-4">
              <div class="md:flex md:items-start">
                <div class="shrink-0 text-center">
                  <div class="fa-stack text-2xl text-hub/15 md:text-xl">
                    <i class="fa-solid fa-circle fa-stack-2x"></i>
                    <i class="fa-solid fa-times fa-stack-1x text-hub"></i>
                  </div>
                </div>
                <div class="mt-3 text-center md:mt-0 md:ml-4 md:text-left">
                  <h3 id="cancel-modal-title" class="mb-4 font-headline text-xl leading-relaxed md:text-2xl">
                    {{ m.hub_billing_manage_cancel_subscription_title }}
                  </h3>
                  <p class="font-p mb-4">
                    <i class="fa-solid fa-calendar text-hub"></i>
                    {{ m.hub_billing_manage_cancel_subscription_access_end_description.replace('{date}', day(data.details.current_period_end)) }}
                  </p>
                  <p v-if="data.terms?.managed" class="font-p mb-4">
                    <i class="fa-solid fa-trash text-hub"></i>
                    {{ m.hub_billing_manage_cancel_subscription_data_deletion_description }}
                  </p>
                  <p v-if="data.details.processor === 'PADDLE_CLASSIC'" class="font-p mb-4">
                    <i class="fa-solid fa-exclamation-triangle text-yellow-500"></i>
                    {{ m.hub_billing_manage_cancel_subscription_final_warning }}
                  </p>
                  <p class="font-p mb-4">
                    <i class="fa-solid fa-envelope text-hub"></i>
                    {{ m.hub_billing_manage_cancel_subscription_confirmation_mail_description }}
                  </p>
                </div>
              </div>
            </div>
            <div class="border-t border-hub p-4 md:flex md:flex-row-reverse md:flex-wrap md:items-center">
              <button :disabled="data.inProgress" type="button" class="btn btn-hub mb-4 w-full shrink-0 md:mb-0 md:ml-3 md:w-auto" @click="hub.cancel()">
                <i :class="data.inProgress ? 'fa-spinner fa-spin' : 'fa-check'" class="fa-solid" aria-hidden="true"></i>
                {{ m.hub_billing_manage_next_payment_cancel_action }}
              </button>
              <button
                :disabled="data.inProgress"
                type="button"
                class="btn btn-outline-gray-500 w-full shrink-0 md:w-auto"
                @click="data.cancelModal.open = false"
              >
                {{ m.hub_billing_manage_cancel_subscription_keep_action }}
              </button>
              <div role="alert" class="md:basis-full">
                <p v-if="data.errorMessage" class="mt-4 text-center text-sm text-red-600 md:text-right">{{ data.errorMessage }}</p>
              </div>
            </div>
          </div>
        </div>
      </dialog>

      <dialog
        ref="changeSeatsDialog"
        class="m-0 h-full max-h-none w-full max-w-none overflow-y-auto bg-transparent p-0 backdrop:bg-gray-500/75"
        aria-labelledby="change-seats-modal-title"
        @cancel="holdDialogWhileInProgress"
        @close="hub.cancelChangeSeats()"
      >
        <div class="flex min-h-full items-end justify-center p-4 text-center md:items-center md:p-0">
          <div class="white-box relative overflow-hidden text-left md:my-8 md:w-full md:max-w-lg">
            <div class="p-4">
              <div class="md:flex md:items-start">
                <div class="shrink-0 text-center">
                  <div class="fa-stack text-2xl text-hub/15 md:text-xl">
                    <i class="fa-solid fa-circle fa-stack-2x"></i>
                    <i class="fa-solid fa-arrows-v fa-stack-1x text-hub"></i>
                  </div>
                </div>
                <div class="mt-3 text-center md:mt-0 md:ml-4 md:text-left">
                  <h3 id="change-seats-modal-title" class="mb-4 font-headline text-xl leading-relaxed md:text-2xl">
                    {{ m.hub_billing_manage_change_quantity_title }}
                  </h3>
                  <div v-show="!data.changeSeatsModal.confirmation">
                    <p class="font-p mb-4">{{ m.hub_billing_manage_change_quantity_description }}</p>
                    <input
                      v-model="data.quantity"
                      :min="data.checkoutContext?.quantity_min"
                      :max="data.checkoutContext?.quantity_max"
                      :placeholder="`min. ${data.checkoutContext?.quantity_min ?? ''}`"
                      type="number"
                      step="1"
                      class="input-box mb-2 w-full"
                      :aria-label="m.hub_billing_manage_status_quantity_description"
                      required
                      @blur="markInvalid"
                    />
                    <p class="mb-4 text-xs text-gray-600">{{ m.hub_billing_manage_change_quantity_amount_description }}</p>
                  </div>
                  <div v-if="data.changeSeatsModal.confirmation">
                    <p class="font-p mb-4">{{ m.hub_billing_manage_change_quantity_confirmation_current_amount_description }}: {{ data.details.seats }}</p>
                    <p class="font-p mb-4">{{ m.hub_billing_manage_change_quantity_confirmation_new_amount_description }}: {{ data.quantity }}</p>
                    <div v-if="Number(data.quantity) > data.details.seats">
                      <div v-if="data.details.processor !== 'ESPOCRM'">
                        <p class="font-p mb-4">
                          <i class="fa-solid fa-exclamation-triangle text-yellow-500"></i>
                          {{ m.hub_billing_manage_change_quantity_confirmation_increase_warning }}
                        </p>
                        <p v-if="!data.details.pauseScheduled" class="font-p mb-4">
                          <i class="fa-solid fa-calendar text-hub"></i>
                          {{ m.hub_billing_manage_next_payment_date_description }}:
                          {{ data.changeSeatsModal.nextPayment ? day(data.changeSeatsModal.nextPayment.date) : '…' }}
                        </p>
                      </div>
                      <p v-else class="font-p mb-4">
                        <i class="fa-solid fa-file-invoice text-hub"></i>
                        {{ m.hub_billing_manage_change_quantity_confirmation_increase_warning_invoice }}
                      </p>
                    </div>
                    <div v-if="Number(data.quantity) < data.details.seats">
                      <p v-if="data.details.processor !== 'ESPOCRM'" class="font-p mb-4">
                        <i class="fa-solid fa-exclamation-triangle text-yellow-500"></i>
                        {{ m.hub_billing_manage_change_quantity_confirmation_decrease_warning }}
                      </p>
                      <p v-else class="font-p mb-4">
                        <i class="fa-solid fa-exclamation-triangle text-yellow-500"></i>
                        {{ m.hub_billing_manage_change_quantity_confirmation_decrease_warning_invoice }}
                      </p>
                    </div>
                    <p v-if="data.details.pauseScheduled" class="font-p mb-4">
                      <i class="fa-solid fa-pause text-yellow-500"></i>
                      {{ m.hub_billing_manage_change_quantity_confirmation_pause_scheduled }}
                    </p>
                    <div v-if="data.details.processor === 'ESPOCRM' && invoicePreview">
                      <p v-if="Number(invoicePreview.prorated_amount) > 0" class="font-p mb-4">
                        <i class="fa-solid fa-money-bill text-hub"></i>
                        {{ m.hub_billing_manage_change_quantity_confirmation_prorated_invoice }}:
                        <span class="font-bold">{{ money(invoicePreview.prorated_amount, invoicePreview.currency) }}</span><span
                          v-if="invoicePreview.tax_rate"
                          class="text-sm text-gray-700"
                          >{{
                            ` (${m.hub_billing_manage_change_quantity_confirmation_incl_vat.replace('{rate}', String(Number(invoicePreview.tax_rate)))})`
                          }}</span
                        >
                      </p>
                      <p v-if="Number(invoicePreview.credited_amount) > 0" class="font-p mb-4">
                        <i class="fa-solid fa-money-bill text-hub"></i>
                        {{ m.hub_billing_manage_change_quantity_confirmation_credited_invoice }}:
                        <span class="font-bold">{{ money(invoicePreview.credited_amount, invoicePreview.currency) }}</span><span
                          v-if="invoicePreview.tax_rate"
                          class="text-sm text-gray-700"
                          >{{
                            ` (${m.hub_billing_manage_change_quantity_confirmation_incl_vat.replace('{rate}', String(Number(invoicePreview.tax_rate)))})`
                          }}</span
                        >
                      </p>
                      <!-- no VAT note here: available credit pools the account's credit notes, which need not share this subscription's tax -->
                      <p v-if="Number(invoicePreview.available_credit) > 0" class="font-p mb-4">
                        <i class="fa-solid fa-info-circle text-hub"></i>
                        {{ m.hub_billing_manage_change_quantity_confirmation_available_credit_invoice }}:
                        <span class="font-bold">{{ money(invoicePreview.available_credit, invoicePreview.currency) }}</span>
                      </p>
                      <p class="font-p mb-4">
                        <i class="fa-solid fa-rotate text-hub"></i>
                        {{ m.hub_billing_manage_change_quantity_confirmation_new_recurring_invoice }}:
                        <span class="font-bold">{{ money(invoicePreview.recurring_amount, invoicePreview.currency) }}</span>
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div class="border-t border-hub p-4 md:flex md:flex-row-reverse md:items-center">
              <button
                v-if="!data.changeSeatsModal.confirmation"
                :disabled="Number(data.quantity) === data.details.seats"
                type="button"
                class="btn btn-hub mb-4 w-full shrink-0 md:mb-0 md:ml-3 md:w-auto"
                @click="hub.askForChangeSeatsConfirmation()"
              >
                <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
                {{ m.hub_billing_manage_modal_continue }}
              </button>
              <!-- Paddle fills nextPayment and EspoCRM fills invoicePreview, so either one means a quote arrived. A scheduled Paddle Billing pause leaves no next payment, so `quoted` stands in for it. The customer must not commit a change whose price the page cannot show. -->
              <button
                v-else
                :disabled="
                  data.inProgress ||
                  !(data.changeSeatsModal.invoicePreview || data.changeSeatsModal.nextPayment || (data.details.pauseScheduled && data.changeSeatsModal.quoted))
                "
                type="button"
                class="btn btn-hub mb-4 w-full shrink-0 md:mb-0 md:ml-3 md:w-auto"
                @click="hub.changeQuantity()"
              >
                <i :class="data.inProgress ? 'fa-spinner fa-spin' : 'fa-check'" class="fa-solid" aria-hidden="true"></i>
                {{ m.hub_billing_manage_modal_confirm }}
              </button>
              <button :disabled="data.inProgress" type="button" class="btn btn-outline-gray-500 w-full shrink-0 md:w-auto" @click="hub.cancelChangeSeats()">
                {{ m.modal_cancel }}
              </button>
              <p v-if="data.errorMessage" class="mt-4 text-center text-sm text-red-600 md:mt-0 md:mr-3 md:text-left">{{ data.errorMessage }}</p>
            </div>
          </div>
        </div>
      </dialog>
    </div>

    <div v-else-if="data.state === 'NEW_CUSTOMER'">
      <dialog
        v-if="data.paymentMethod === 'invoice'"
        ref="invoiceDialog"
        class="m-0 h-full max-h-none w-full max-w-none overflow-y-auto bg-transparent p-0 backdrop:bg-gray-500/75"
        aria-labelledby="invoice-checkout-modal-title"
        @cancel="holdDialogWhileInProgress"
        @close="hub.onInvoiceCheckoutModalClosed()"
      >
        <div class="flex min-h-full items-end justify-center p-4 text-center md:items-center md:p-0">
          <!-- eslint-disable-next-line vuejs-accessibility/no-static-element-interactions -- Enter in the dialog's fields presses its buy button, a type="button" that implicit submission skips. -->
          <div class="white-box relative overflow-hidden text-left md:my-8 md:w-full md:max-w-3xl" @keydown.enter="onInvoiceDialogEnter">
            <button
              :disabled="data.inProgress"
              type="button"
              class="absolute top-3 right-4 text-gray-500 hover:text-gray-700"
              :aria-label="m.modal_cancel"
              @click="data.invoiceCheckoutModal.open = false"
            >
              <i class="fa-solid fa-times" aria-hidden="true"></i>
            </button>
            <div class="md:grid md:grid-cols-5">
              <div class="bg-gray-100 p-4 md:col-span-2 md:border-r md:border-gray-200">
                <h3 id="invoice-checkout-modal-title" class="label-uppercase mb-4">{{ m.hub_billing_checkout_invoice_confirm_title }}</h3>
                <div v-if="data.invoicePrice" :class="{ 'opacity-50': data.invoicePriceLoading }">
                  <p class="text-3xl font-bold md:text-4xl">{{ money(data.invoicePrice.total, data.invoicePrice.currency) }}</p>
                  <p class="text-gray-700">
                    {{ m.hub_billing_checkout_invoice_total_suffix }}
                    <span v-if="data.invoice.address_country === 'DE'">{{ m.hub_billing_checkout_invoice_total_vat_hint }}</span>
                  </p>
                  <p v-if="data.invoice.address_country !== '' && data.invoice.address_country !== 'DE'" class="mt-1 text-xs text-gray-600">
                    {{ m.hub_billing_checkout_invoice_total_reverse_charge_hint }}
                  </p>
                  <div class="my-4 border-t border-gray-200"></div>
                  <p class="mb-2 font-medium">{{ data.invoicePrice.product_name }}</p>
                  <div class="mb-2 flex items-center gap-2">
                    <button
                      type="button"
                      :disabled="data.inProgress"
                      class="shrink-0 rounded-sm border border-gray-300 bg-gray-300 px-3 py-2 text-gray-700 hover:border-gray-400 hover:bg-gray-400 focus:border-secondary focus:bg-gray-400"
                      :aria-label="m.hub_billing_checkout_invoice_quantity_decrease"
                      @click="hub.changeInvoiceQuantity(-1)"
                    >
                      <i class="fa-solid fa-minus" aria-hidden="true"></i>
                    </button>
                    <input
                      v-model="data.quantity"
                      :disabled="data.inProgress"
                      :min="data.checkoutContext?.quantity_min"
                      :max="data.checkoutContext?.quantity_max"
                      type="number"
                      step="1"
                      class="input-box w-16 text-center"
                      :aria-label="m.hub_billing_manage_status_quantity_description"
                      required
                      @input="hub.onInvoiceQuantityChanged()"
                      @change="hub.setInvoiceQuantity(parseInt(String(data.quantity), 10))"
                    />
                    <button
                      type="button"
                      :disabled="data.inProgress"
                      class="shrink-0 rounded-sm border border-gray-300 bg-gray-300 px-3 py-2 text-gray-700 hover:border-gray-400 hover:bg-gray-400 focus:border-secondary focus:bg-gray-400"
                      :aria-label="m.hub_billing_checkout_invoice_quantity_increase"
                      @click="hub.changeInvoiceQuantity(1)"
                    >
                      <i class="fa-solid fa-plus" aria-hidden="true"></i>
                    </button>
                  </div>
                  <p class="text-sm text-gray-700">
                    {{ m.hub_billing_checkout_invoice_confirm_unit_price }}:
                    <s v-if="data.invoicePrice.list_unit_price != data.invoicePrice.unit_price" class="text-gray-500">{{
                      money(data.invoicePrice.list_unit_price, data.invoicePrice.currency)
                    }}</s>
                    <span class="font-medium">{{ money(data.invoicePrice.unit_price, data.invoicePrice.currency) }}</span>
                  </p>
                </div>
                <p v-if="!data.invoicePrice && data.invoicePriceLoading" class="font-p text-gray-700">
                  <i class="fa-solid fa-spinner fa-spin"></i>
                  {{ m.hub_billing_checkout_invoice_price_loading }}
                </p>
                <div v-if="data.invoicePriceError">
                  <p class="mb-2 text-sm text-red-600">{{ m.hub_billing_checkout_invoice_price_error }}</p>
                  <button type="button" class="text-btn text-sm text-hub" @click="hub.loadInvoicePrice()">
                    <i class="fa-solid fa-rotate-right"></i>
                    {{ m.hub_billing_checkout_invoice_price_retry }}
                  </button>
                </div>
              </div>
              <div class="p-4 md:col-span-3">
                <div class="mb-4">
                  <label class="label-uppercase mb-2" for="invoice-email">{{ m.hub_billing_checkout_invoice_email }}</label>
                  <input id="invoice-email" v-model="data.email" readonly type="email" class="input-box w-full" />
                  <p class="mt-1 text-xs text-gray-600">{{ m.hub_billing_checkout_invoice_email_hint }}</p>
                </div>
                <!-- Disabled while the dialog is closed, so a hidden invalid value cannot block reopening it. The pattern asks for the dotted domain the CRM requires and type="email" does not. -->
                <div class="mb-4">
                  <label class="label-uppercase mb-2" for="invoice-recipient-email">{{ m.hub_billing_checkout_invoice_recipient_email }}</label>
                  <input
                    id="invoice-recipient-email"
                    v-model="data.invoice.invoice_email"
                    :disabled="!data.invoiceCheckoutModal.open"
                    type="email"
                    pattern="[^@\s]+@[^@\s]+\.[^@\s]+"
                    class="input-box w-full"
                  />
                  <p class="mt-1 text-xs text-gray-600">{{ m.hub_billing_checkout_invoice_recipient_email_hint }}</p>
                </div>
                <p v-if="data.checkoutContext?.billing_details" class="mb-4 text-xs text-gray-600">{{ m.hub_billing_checkout_invoice_details_on_file }}</p>
                <div class="mb-4">
                  <label class="label-uppercase mb-2" for="invoice-account-name">{{ m.hub_billing_checkout_invoice_account_name }}</label>
                  <input
                    id="invoice-account-name"
                    v-model="data.invoice.account_name"
                    maxlength="200"
                    :readonly="!!data.checkoutContext?.billing_details"
                    :required="data.invoiceCheckoutModal.open"
                    type="text"
                    class="input-box w-full"
                  />
                </div>
                <div class="mb-4">
                  <label class="label-uppercase mb-2" for="invoice-address-street">{{ m.hub_billing_checkout_invoice_address_street }}</label>
                  <input
                    id="invoice-address-street"
                    v-model="data.invoice.address_street"
                    maxlength="200"
                    :readonly="!!data.checkoutContext?.billing_details"
                    :required="data.invoiceCheckoutModal.open"
                    type="text"
                    class="input-box w-full"
                  />
                </div>
                <div class="flex flex-wrap md:flex-nowrap">
                  <div class="mb-4 w-full md:w-1/2 md:pr-3">
                    <label class="label-uppercase mb-2" for="invoice-address-postal-code">{{ m.hub_billing_checkout_invoice_address_postal_code }}</label>
                    <input
                      id="invoice-address-postal-code"
                      v-model="data.invoice.address_postal_code"
                      maxlength="20"
                      :readonly="!!data.checkoutContext?.billing_details"
                      :required="data.invoiceCheckoutModal.open"
                      type="text"
                      class="input-box w-full"
                    />
                  </div>
                  <div class="mb-4 w-full md:w-1/2 md:pl-3">
                    <label class="label-uppercase mb-2" for="invoice-address-city">{{ m.hub_billing_checkout_invoice_address_city }}</label>
                    <input
                      id="invoice-address-city"
                      v-model="data.invoice.address_city"
                      maxlength="100"
                      :readonly="!!data.checkoutContext?.billing_details"
                      :required="data.invoiceCheckoutModal.open"
                      type="text"
                      class="input-box w-full"
                    />
                  </div>
                </div>
                <div class="mb-4">
                  <label class="label-uppercase mb-2" for="invoice-address-country">{{ m.hub_billing_checkout_invoice_address_country }}</label>
                  <select
                    id="invoice-address-country"
                    v-model="data.invoice.address_country"
                    :disabled="!!data.checkoutContext?.billing_details"
                    :required="data.invoiceCheckoutModal.open"
                    class="input-box w-full"
                  >
                    <option value="">{{ m.hub_billing_checkout_invoice_address_country_placeholder }}</option>
                    <option v-for="country in euCountries" :key="country.code" :value="country.code">{{ country.name }}</option>
                  </select>
                  <p class="mt-1 text-xs text-gray-600">{{ m.hub_billing_checkout_invoice_non_eu_hint }}</p>
                </div>
                <div class="mb-4">
                  <label class="label-uppercase mb-2" for="invoice-vat-id">{{ m.hub_billing_checkout_invoice_vat_id }}</label>
                  <input
                    id="invoice-vat-id"
                    v-model="data.invoice.vat_id"
                    maxlength="14"
                    :readonly="!!data.checkoutContext?.billing_details"
                    :disabled="!data.invoiceCheckoutModal.open"
                    type="text"
                    class="input-box w-full"
                    pattern="[A-Z]{2}[A-Z0-9]{2,12}"
                    :required="data.invoiceCheckoutModal.open && data.invoice.address_country !== '' && data.invoice.address_country !== 'DE'"
                    @input="data.invoice.vat_id = data.invoice.vat_id.toUpperCase()"
                  />
                  <p class="mt-1 text-xs text-gray-600">{{ m.hub_billing_checkout_invoice_vat_id_hint }}</p>
                </div>
                <div class="text-center">
                  <p class="font-p mb-4">{{ m.hub_billing_checkout_invoice_instruction }}</p>
                  <p class="font-p mb-4">
                    <Checkbox
                      v-model="acceptTerms"
                      :label="data.terms?.managed ? m.accept_hub_managed_terms_and_privacy : m.accept_hub_self_hosted_terms_and_privacy"
                    />
                  </p>
                  <!-- Challenges expire within a minute, too short to fill the form, so the buy button solves a fresh one
                       (reset + verify), and its verified event submits the checkout through a one-shot guard. The initial
                       onload solve keeps the widget's own required checkbox from blocking form submits. The widget shows
                       only on error, so the customer sees altcha's own message. -->
                  <div v-show="captchaState === 'error'">
                    <Captcha
                      ref="invoiceCaptcha"
                      :challenge-url="`${config.apiBaseUrl}/billing/espocrm/checkout/challenge`"
                      :strings="altchaStrings"
                      auto="onload"
                      @statechange="onInvoiceCaptchaStateChange"
                      @verified="onInvoiceCaptchaVerified"
                    />
                  </div>
                </div>
              </div>
            </div>
            <div class="border-t border-hub p-4 md:flex md:flex-row-reverse md:items-center">
              <button
                ref="invoiceBuyButton"
                :disabled="
                  !invoiceCaptcha?.ready ||
                  data.inProgress ||
                  !acceptTerms ||
                  !data.invoicePrice ||
                  data.invoicePriceLoading ||
                  data.invoicePriceQuantity !== Number(data.quantity)
                "
                type="button"
                class="btn btn-hub mb-4 w-full shrink-0 md:mb-0 md:ml-3 md:w-auto"
                @click="hub.startInvoiceCheckout()"
              >
                <i :class="data.inProgress ? 'fa-spinner fa-spin' : 'fa-file-invoice'" class="fa-solid" aria-hidden="true"></i>
                {{ m.hub_billing_checkout_invoice_submit }}
              </button>
              <button
                :disabled="data.inProgress"
                type="button"
                class="btn btn-outline-gray-500 w-full shrink-0 md:w-auto"
                @click="data.invoiceCheckoutModal.open = false"
              >
                {{ m.modal_cancel }}
              </button>
              <p v-if="data.errorMessage" class="mt-4 text-center text-sm text-red-600 md:mt-0 md:mr-3 md:text-left">{{ data.errorMessage }}</p>
            </div>
          </div>
        </div>
      </dialog>
      <header class="mb-6">
        <h1 class="font-h1 mb-8">{{ pageTitle }}</h1>
        <p class="lead">{{ m.hub_billing_checkout_description }}</p>
      </header>
      <div class="mb-12 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div class="flex justify-center">
          <button
            type="button"
            class="w-1/2 rounded-l border border-gray-300 bg-gray-300 py-2 text-gray-700 hover:border-gray-400 hover:bg-gray-400 focus:border-secondary focus:bg-gray-400"
            :class="{ 'border-gray-400 bg-gray-400 font-medium text-gray-800': audience === 'business' }"
            @click="audience = 'business'"
          >
            <i class="fa-building" :class="audience === 'business' ? 'fas' : 'far'"></i>
            {{ m.hub_billing_checkout_audience_business }}
          </button>
          <button
            type="button"
            class="w-1/2 rounded-r border border-gray-300 bg-gray-300 py-2 text-gray-700 hover:border-gray-400 hover:bg-gray-400 focus:border-secondary focus:bg-gray-400"
            :class="{ 'border-gray-400 bg-gray-400 font-medium text-gray-800': audience === 'consumer' }"
            @click="audience = 'consumer'"
          >
            <i class="fa-house" :class="audience === 'consumer' ? 'fas' : 'far'"></i>
            {{ m.hub_billing_checkout_audience_consumer }}
          </button>
        </div>
        <div class="hidden md:block"></div>
        <div class="white-box">
          <div class="border-b border-hub p-4">
            <h2 class="mb-4 inline-flex rounded-full bg-hub/10 px-4 py-1 text-sm font-medium tracking-wide text-hub uppercase">
              {{ m.hub_billing_checkout_standard_title }}
            </h2>
            <div v-if="data.terms?.unit_price == null" class="flex items-center gap-2">
              <!-- eslint-disable-next-line vuejs-accessibility/click-events-have-key-events, vuejs-accessibility/no-static-element-interactions -- A pointer shortcut; the switch beside it is the keyboard path. -->
              <span
                class="cursor-pointer text-xs font-bold tracking-wide uppercase"
                :class="data.billingInterval === 'monthly' ? 'text-gray-700' : 'text-gray-500'"
                @click="data.paymentMethod !== 'invoice' && (data.billingInterval = 'monthly')"
                >{{ m.hub_billing_monthly }}</span
              >
              <button
                type="button"
                class="relative inline-flex h-4 w-8 shrink-0 cursor-pointer rounded-full border-2 border-transparent bg-hub transition-colors duration-200 ease-in-out focus:ring-1 focus:ring-hub focus:ring-offset-1 focus:outline-hidden"
                role="switch"
                :aria-checked="data.billingInterval === 'yearly'"
                aria-labelledby="billing-interval-yearly"
                :disabled="data.paymentMethod === 'invoice'"
                :class="{ 'cursor-not-allowed opacity-50': data.paymentMethod === 'invoice' }"
                @click="toggleBillingInterval"
              >
                <span
                  aria-hidden="true"
                  class="pointer-events-none inline-block size-3 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out"
                  :class="data.billingInterval === 'monthly' ? 'translate-x-0' : 'translate-x-4'"
                ></span>
              </button>
              <!-- eslint-disable-next-line vuejs-accessibility/click-events-have-key-events, vuejs-accessibility/no-static-element-interactions -- A pointer shortcut; the switch beside it is the keyboard path. -->
              <span
                id="billing-interval-yearly"
                class="cursor-pointer text-xs font-bold tracking-wide uppercase"
                :class="data.billingInterval === 'yearly' ? 'text-gray-700' : 'text-gray-500'"
                @click="data.billingInterval = 'yearly'"
                >{{ m.hub_billing_yearly }}</span
              >
              <span v-if="(data.savingsPercent ?? 0) > 0" class="rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-white"
                >{{ m.hub_billing_save }} {{ data.savingsPercent }}%</span
              >
            </div>
            <p class="flex items-baseline gap-2">
              <span class="text-5xl font-bold">{{ money(audience === 'business' ? planPrice?.netAmount : planPrice?.grossAmount, planPrice?.currency) }}</span>
              <span class="text-gray-700">{{ audience === 'business' ? m.pricing_vat_excluded : m.pricing_vat_included }}</span>
            </p>
            <p class="mb-4 text-lg text-gray-500">
              {{ data.billingInterval === 'monthly' ? m.hub_billing_checkout_standard_description_monthly : m.hub_billing_checkout_standard_description }}
            </p>
          </div>
          <div class="px-4 py-8">
            <div class="flex flex-wrap md:flex-nowrap">
              <div class="mb-4 w-full md:w-1/2 md:pr-3">
                <label class="label-uppercase mb-2" for="checkout-hub-id">{{ m.hub_billing_checkout_standard_hubid }}</label>
                <input id="checkout-hub-id" v-model="data.hubId" type="text" class="input-box mb-2 w-full" readonly />
                <p class="text-xs text-gray-600">{{ m.hub_billing_checkout_standard_hubid_description }}</p>
              </div>
              <div class="mb-4 w-full md:w-1/2 md:pl-3">
                <label class="label-uppercase mb-2" for="checkout-quantity">{{ m.hub_billing_checkout_standard_quantity }}</label>
                <input
                  id="checkout-quantity"
                  v-model="data.quantity"
                  :min="data.checkoutContext?.quantity_min"
                  :max="data.checkoutContext?.quantity_max"
                  :placeholder="`min. ${data.checkoutContext?.quantity_min ?? ''}`"
                  type="number"
                  step="1"
                  class="input-box mb-2 w-full"
                  required
                  @blur="markInvalid"
                />
                <p class="text-xs text-gray-600">{{ m.hub_billing_checkout_standard_quantity_description }}</p>
              </div>
            </div>
            <div class="mb-4">
              <p id="checkout-payment-method" class="label-uppercase mb-2">{{ m.hub_billing_checkout_payment_method }}</p>
              <div class="flex" role="group" aria-labelledby="checkout-payment-method">
                <button
                  type="button"
                  class="w-1/2 rounded-l border border-gray-300 bg-gray-300 py-2 text-gray-700 hover:border-gray-400 hover:bg-gray-400 focus:border-secondary focus:bg-gray-400"
                  :class="{ 'border-gray-400 bg-gray-400 font-medium text-gray-800': data.paymentMethod === 'card' }"
                  :aria-pressed="data.paymentMethod === 'card'"
                  @click="data.paymentMethod = 'card'"
                >
                  <i class="fa-solid fa-credit-card"></i>
                  {{ m.hub_billing_checkout_payment_method_card }}
                </button>
                <button
                  type="button"
                  class="w-1/2 rounded-r border border-gray-300 bg-gray-300 py-2 text-gray-700 hover:border-gray-400 hover:bg-gray-400 focus:border-secondary focus:bg-gray-400"
                  :class="{ 'border-gray-400 bg-gray-400 font-medium text-gray-800': data.paymentMethod === 'invoice' }"
                  :aria-pressed="data.paymentMethod === 'invoice'"
                  @click="selectInvoicePayment"
                >
                  <i class="fa-solid fa-file-invoice"></i>
                  {{ m.hub_billing_checkout_payment_method_invoice }}
                </button>
              </div>
            </div>
            <div v-if="data.paymentMethod === 'card'">
              <div>
                <label class="label-uppercase mb-2" for="card-email">{{ m.hub_billing_checkout_standard_email }}</label>
                <input id="card-email" v-model="data.email" readonly type="email" class="input-box w-full" />
              </div>
              <div class="mt-8 text-center">
                <p class="font-p mb-4">{{ m.hub_billing_checkout_standard_instruction }}</p>
                <p class="font-p mb-4">
                  <Checkbox
                    v-model="acceptTerms"
                    :label="data.terms?.managed ? m.accept_hub_managed_terms_and_privacy : m.accept_hub_self_hosted_terms_and_privacy"
                  />
                </p>
                <Captcha
                  ref="cardCaptcha"
                  :challenge-url="`${config.apiBaseUrl}/billing/paddle/checkout/challenge`"
                  :strings="altchaStrings"
                  @statechange="captchaState = $event"
                  @verified="data.cardCaptcha = $event"
                />
                <button
                  :disabled="!cardCaptcha?.ready || data.inProgress || !acceptTerms || captchaState === 'verifying'"
                  type="submit"
                  class="btn btn-hub w-full lg:w-1/2"
                >
                  <i :class="data.inProgress ? 'fa-spinner fa-spin' : 'fa-shopping-cart fa-check'" class="fa-solid" aria-hidden="true"></i>
                  {{ m.hub_billing_checkout_standard_submit }}
                </button>
                <p :class="{ hidden: !data.errorMessage }" class="mt-2 text-sm text-red-600">{{ data.errorMessage }}</p>
              </div>
            </div>
            <div v-else class="mt-8 text-center">
              <p class="font-p mb-4">{{ m.hub_billing_checkout_invoice_instruction }}</p>
              <p class="mb-4 text-xs text-gray-600">{{ m.hub_billing_checkout_invoice_non_eu_hint }}</p>
              <button type="button" class="btn btn-hub w-full lg:w-1/2" @click="hub.openInvoiceCheckoutModal()">
                <i class="fa-solid fa-shopping-cart" aria-hidden="true"></i>
                {{ m.hub_billing_checkout_standard_submit }}
              </button>
              <p :class="{ hidden: !data.errorMessage }" class="mt-2 text-sm text-red-600">{{ data.errorMessage }}</p>
            </div>
          </div>
        </div>
        <div class="white-box flex flex-col">
          <div class="border-b border-hub p-4">
            <h2 class="mb-4 inline-flex rounded-full bg-hub/10 px-4 py-1 text-sm font-medium tracking-wide text-hub uppercase">
              {{ m.hub_billing_checkout_enterprise_title }}
            </h2>
            <div v-if="data.terms?.unit_price == null" class="lg:h-[22px]"></div>
            <p class="text-5xl font-bold">{{ m.hub_billing_checkout_enterprise_statement }}</p>
            <p class="mb-4 text-lg text-gray-500">{{ m.hub_billing_checkout_enterprise_description }}</p>
          </div>
          <div class="grow">
            <div class="flex h-full flex-col items-center px-4 py-8 text-center">
              <h3 class="font-h3 mb-4 md:mb-0">{{ m.hub_billing_checkout_enterprise_subtitle }}</h3>
              <div class="mb-4 md:my-auto lg:max-w-sm">
                <div class="fa-stack mb-4 text-5xl text-hub/15">
                  <i class="fa-solid fa-circle fa-stack-2x"></i>
                  <i class="fa-solid fa-building fa-stack-1x text-hub"></i>
                </div>
                <p class="font-p">{{ m.hub_billing_checkout_enterprise_cta }}</p>
              </div>
              <a href="mailto:hub@cryptomator.org" role="button" class="btn btn-hub w-full lg:w-1/2"
                ><i class="fa-solid fa-envelope"></i> {{ m.hub_billing_checkout_enterprise_action }}</a
              >
            </div>
          </div>
        </div>
      </div>
      <h2 class="font-h2 mt-24 mb-4">{{ m.faq_title }}</h2>
      <slot name="faq" />
    </div>

    <div v-else-if="data.state === 'CONTRACT_BILLING'" class="mx-auto max-w-xl text-center">
      <h3 class="mb-4 font-headline text-xl leading-relaxed md:text-2xl">{{ m.hub_billing_generic_title }}</h3>
      <p class="font-p mb-4">
        <i class="fa-solid fa-info-circle"></i>
        {{ m.hub_billing_contractbilling_description }}
      </p>
      <a href="mailto:hub@cryptomator.org" role="button" class="btn btn-outline-hub px-8"><i class="fa-solid fa-envelope"></i> {{ m.hub_contact_us_button }}</a>
    </div>

    <div v-else-if="data.state === 'CHECKOUT_SUCCESS'" class="mx-auto max-w-xl">
      <header class="mb-6">
        <h1 class="font-h1">{{ pageTitle }}</h1>
      </header>
      <p class="font-p mb-4">
        <i class="fa-solid fa-circle-check text-hub"></i>
        {{ m.hub_billing_checkout_success_description }}
      </p>
      <p v-if="data.paymentMethod === 'invoice'" class="font-p mb-4">
        <i class="fa-solid fa-file-invoice text-hub"></i>
        {{ m.hub_billing_checkout_success_invoice_description }}
      </p>
      <HubLicenseBlock
        v-if="data.session"
        :token="data.token"
        :return-url="data.returnUrl"
        :needs-token-refresh="data.needsTokenRefresh"
        :in-progress="data.inProgress"
        :m="m"
        @retry="hub.retryLicense()"
        @transfer="hub.transferTokenToHub()"
      />
      <p v-if="data.paymentMethod === 'card' && !data.token && !data.needsTokenRefresh" class="font-p mt-4 mb-4">
        <i class="fa-solid fa-info-circle"></i>
        {{ m.hub_billing_checkout_success_license_delayed_description }}
        <a href="mailto:hub@cryptomator.org" class="text-link-hub"><i class="fa-solid fa-envelope"></i> {{ m.hub_contact_us_button }}</a>
      </p>
      <p :class="{ hidden: !data.errorMessage }" class="mt-2 text-sm text-red-600">{{ data.errorMessage }}</p>
    </div>
  </form>
</template>
