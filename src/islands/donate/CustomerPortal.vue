<script setup lang="ts">
import { onMounted, reactive, ref, useTemplateRef } from 'vue';
import { postForm } from '@/client/api';
import { formValid, markInvalid } from '@/islands/shared/form-validity';

const props = defineProps<{
  apiBaseUrl: string;
  m: Record<string, string>;
  successMessage: string;
  contactUs: string;
}>();

const form = useTemplateRef<HTMLFormElement>('form');
const hydrated = ref(false);
const feedback = reactive({ errorMessage: '', success: false, inProgress: false });
const email = ref('');

function request() {
  if (!formValid(form.value, (message) => (feedback.errorMessage = message))) {
    return;
  }
  feedback.inProgress = true;
  feedback.errorMessage = '';
  feedback.success = false;
  postForm(`${props.apiBaseUrl}/donations/stripe/portal/request-link`, { email: email.value }).then(
    () => {
      feedback.success = true;
      feedback.inProgress = false;
      feedback.errorMessage = '';
    },
    (error) => {
      feedback.success = false;
      feedback.inProgress = false;
      feedback.errorMessage = error.message || 'Requesting customer portal failed.';
    },
  );
}

onMounted(() => (hydrated.value = true));
</script>

<template>
  <div>
    <form v-show="!feedback.success" ref="form" class="mx-auto max-w-xl" novalidate @submit.prevent="request">
      <p class="font-p mb-4">{{ m.donate_customer_portal_instruction }}</p>
      <div class="flex items-center justify-center rounded-sm bg-gray-300">
        <input
          v-model="email"
          type="email"
          class="input-box grow rounded-r-none focus:border-secondary"
          :placeholder="m.donate_customer_portal_email_placeholder"
          :aria-label="m.donate_customer_portal_email_placeholder"
          required
          @blur="markInvalid"
        />
        <button
          :disabled="!hydrated || feedback.inProgress"
          type="submit"
          class="btn btn-primary flex shrink-0 items-center gap-1 rounded-l-none px-4"
          data-umami-event="donate-customer-portal-form"
        >
          <i :class="feedback.inProgress ? 'fa-spinner fa-spin' : 'fa-envelope'" class="fa-solid" aria-hidden="true"></i>
          {{ m.donate_customer_portal_retrieve }}
        </button>
      </div>
      <p :class="{ hidden: !feedback.errorMessage }" class="mt-2 text-sm text-red-600">{{ feedback.errorMessage }}</p>
    </form>

    <div v-show="feedback.success">
      <p class="font-p mb-4" v-html="successMessage"></p>
      <p class="font-p" v-html="contactUs"></p>
    </div>
  </div>
</template>
