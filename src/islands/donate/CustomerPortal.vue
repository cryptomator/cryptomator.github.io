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
    <form v-show="!feedback.success" ref="form" class="max-w-xl mx-auto" novalidate @submit.prevent="request">
      <p class="font-p mb-4">{{ m.donate_customer_portal_instruction }}</p>
      <div class="flex justify-center items-center rounded-sm bg-gray-300">
        <input v-model="email" type="email" class="grow input-box rounded-r-none focus:border-secondary" :placeholder="m.donate_customer_portal_email_placeholder" :aria-label="m.donate_customer_portal_email_placeholder" required @blur="markInvalid" />
        <button :disabled="!hydrated || feedback.inProgress" type="submit" class="shrink-0 flex items-center gap-1 btn btn-primary rounded-l-none px-4" data-umami-event="donate-customer-portal-form">
          <i :class="feedback.inProgress ? 'fa-spinner fa-spin' : 'fa-envelope'" class="fa-solid" aria-hidden="true"></i> {{ m.donate_customer_portal_retrieve }}
        </button>
      </div>
      <p :class="{ hidden: !feedback.errorMessage }" class="text-sm text-red-600 mt-2">{{ feedback.errorMessage }}</p>
    </form>

    <div v-show="feedback.success">
      <p class="font-p mb-4" v-html="successMessage"></p>
      <p class="font-p" v-html="contactUs"></p>
    </div>
  </div>
</template>
