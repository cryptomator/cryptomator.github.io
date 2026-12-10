<script setup lang="ts">
import { reactive, ref, useId, useTemplateRef } from 'vue';
import { postJson } from '@/client/api';
import Captcha from '@/islands/shared/Captcha.vue';
import Checkbox from '@/islands/shared/Checkbox.vue';
import type { AltchaMessages } from '@/islands/shared/altcha-strings';
import { formValid, markInvalid } from '@/islands/shared/form-validity';

/** The contributor, influencer and other supporter certificate requests. */
const props = defineProps<{
  type: 'contributor' | 'influencer' | 'other';
  apiBaseUrl: string;
  m: Record<string, string>;
  successTitle: string;
  altchaStrings: AltchaMessages;
  workerUrl: string;
}>();

const fields: Record<string, string> = {
  contributor: { github_username: '', github_contribution_link: '' },
  influencer: { reference: '' },
  other: { reason: '' },
}[props.type];
const form = useTemplateRef<HTMLFormElement>('form');
const captcha = useTemplateRef<InstanceType<typeof Captcha>>('captcha');
const feedback = reactive({ success: false, inProgress: false, errorMessage: '' });
const submitData = reactive<Record<string, string | null>>({ captcha: null, type: props.type, email: '', ...fields });
const acceptTerms = ref(false);
const captchaState = ref<string | null>(null);
const id = useId();

function onSubmit() {
  request();
  captcha.value?.reset();
}

function request() {
  if (!formValid(form.value, (message) => (feedback.errorMessage = message))) {
    return;
  }
  feedback.success = false;
  feedback.inProgress = true;
  feedback.errorMessage = '';
  postJson(`${props.apiBaseUrl}/connect/contact/request-supporter-cert`, submitData).then(
    () => {
      feedback.success = true;
      feedback.inProgress = false;
      feedback.errorMessage = '';
    },
    (error) => {
      feedback.success = false;
      feedback.inProgress = false;
      feedback.errorMessage = error.message || 'Requesting supporter certificate failed.';
    },
  );
}
</script>

<template>
  <div>
    <form v-show="!feedback.success" ref="form" @submit.prevent="onSubmit">
      <template v-if="type === 'contributor'">
        <div class="mb-4">
          <label class="label-uppercase mb-2" :for="`${id}-github_username`">{{ m.supporter_cert_contributor_github_username }}</label>
          <input
            :id="`${id}-github_username`"
            v-model="submitData.github_username"
            type="text"
            class="input-box w-full"
            pattern="^[A-Za-z\d](?:[A-Za-z\d]|-(?=[A-Za-z\d])){0,38}$"
            maxlength="39"
            :placeholder="m.supporter_cert_contributor_github_username_placeholder"
            required
            @blur="markInvalid"
          />
        </div>
        <div class="mb-4">
          <label class="label-uppercase mb-2" :for="`${id}-github_contribution_link`">{{ m.supporter_cert_contributor_github_contribution_link }}</label>
          <input
            :id="`${id}-github_contribution_link`"
            v-model="submitData.github_contribution_link"
            type="url"
            class="input-box w-full"
            :placeholder="m.supporter_cert_contributor_github_contribution_link_placeholder"
            required
            @blur="markInvalid"
          />
        </div>
      </template>
      <div v-else-if="type === 'influencer'" class="mb-4">
        <label class="label-uppercase mb-2" :for="`${id}-reference`">{{ m.supporter_cert_influencer_reference }}</label>
        <textarea
          :id="`${id}-reference`"
          v-model="submitData.reference"
          class="input-box w-full"
          rows="5"
          maxlength="800"
          :placeholder="m.supporter_cert_influencer_reference_placeholder"
          required
          @blur="markInvalid"
        ></textarea>
      </div>
      <div v-else class="mb-4">
        <label class="label-uppercase mb-2" :for="`${id}-reason`">{{ m.supporter_cert_other_reason }}</label>
        <textarea
          :id="`${id}-reason`"
          v-model="submitData.reason"
          class="input-box w-full"
          rows="5"
          maxlength="800"
          :placeholder="m.supporter_cert_other_reason_placeholder"
          required
          @blur="markInvalid"
        ></textarea>
      </div>
      <div class="mb-4">
        <label class="label-uppercase mb-2" :for="`${id}-email`">{{ m.supporter_cert_common_email }}</label>
        <input
          :id="`${id}-email`"
          v-model="submitData.email"
          type="email"
          class="input-box w-full"
          :placeholder="m.supporter_cert_common_email_placeholder"
          required
          @blur="markInvalid"
        />
      </div>
      <div class="mt-8 text-center">
        <p v-if="type === 'contributor'" class="font-p mb-4" v-html="m.supporter_cert_contributor_instruction"></p>
        <p v-else class="font-p mb-4">{{ m[`supporter_cert_${type}_instruction`] }}</p>
        <p class="font-p mb-4"><Checkbox v-model="acceptTerms" :label="m.accept_terms_and_privacy" /></p>
        <button
          :disabled="!captcha?.ready || feedback.inProgress || !acceptTerms || captchaState === 'verifying'"
          type="submit"
          class="btn btn-primary w-full md:w-64"
          :data-umami-event="`supporter-cert-${type}-form`"
        >
          <i :class="feedback.inProgress ? 'fa-spinner fa-spin' : 'fa-paper-plane'" class="fa-solid" aria-hidden="true"></i>
          {{ m.supporter_cert_common_submit }}
        </button>
        <Captcha
          ref="captcha"
          :challenge-url="`${apiBaseUrl}/connect/contact/challenge`"
          :worker-url="workerUrl"
          :strings="altchaStrings"
          @statechange="captchaState = $event"
          @verified="submitData.captcha = $event"
        />
        <p :class="{ hidden: !feedback.errorMessage }" class="mt-2 text-sm text-red-600">{{ feedback.errorMessage }}</p>
      </div>
    </form>

    <div v-show="feedback.success">
      <h3 class="font-h3 mb-4" v-html="successTitle"></h3>
      <p class="font-p">{{ m.supporter_cert_common_success_description }}</p>
    </div>
  </div>
</template>
