<script setup lang="ts">
import { onMounted, reactive, ref, useTemplateRef } from 'vue';
import { get } from '@/client/api';
import { formatBerlin } from '@/client/format';
import NewsletterForm from '@/islands/forms/NewsletterForm.vue';
import { useApiForm } from '@/islands/forms/useApiForm';
import Captcha from '@/islands/shared/Captcha.vue';
import Checkbox from '@/islands/shared/Checkbox.vue';
import type { AltchaMessages } from '@/islands/shared/altcha-strings';
import { markInvalid } from '@/islands/shared/form-validity';

type Localized = Record<string, string>;

interface WebinarResponse {
  name: string;
  status: string;
  language: string;
  dateStart: string | null;
  speaker: { name: string; title: string | null; avatarUrl: string | null } | null;
  metadata: { lead?: Localized; learn?: { title: Localized; items: Localized[] } } | null;
}

const props = defineProps<{
  apiBaseUrl: string;
  webinarId: string;
  lang: string;
  m: Record<string, string>;
  successEmoji: string;
  altchaStrings: AltchaMessages;
}>();

const form = useTemplateRef<HTMLFormElement>('form');
const captcha = useTemplateRef<InstanceType<typeof Captcha>>('captcha');
const submitData = reactive({
  webinarId: props.webinarId,
  firstName: '',
  lastName: '',
  email: '',
  company: '',
  captcha: null as string | null,
  acceptNewsletter: false,
  language: props.lang,
});
const { feedback, request } = useApiForm(form, `${props.apiBaseUrl}/connect/contact/register-webinar`, submitData);
const webinar = reactive({
  status: null as string | null,
  name: '',
  language: '',
  dateStart: null as string | null,
  lead: '',
  speakerName: '',
  speakerTitle: '',
  speakerImage: '',
  learnTitle: '',
  learnItems: [] as string[],
});
const acceptTerms = ref(false);
const captchaState = ref<string | null>(null);
const languageNames: Localized = { en: props.m.webinar_language_en, de: props.m.webinar_language_de };

function onSubmit() {
  request();
  captcha.value?.reset();
}

onMounted(() => {
  get<WebinarResponse>(`${props.apiBaseUrl}/connect/contact/webinar/${props.webinarId}`).then(
    (data) => {
      // the CRM leaves the date, the speaker and the metadata empty until they are filled in, which must not hide the page
      Object.assign(webinar, {
        name: data.name,
        status: data.status,
        language: languageNames[data.language],
        dateStart: data.dateStart ? `${data.dateStart.replace(' ', 'T')}Z` : null,
        lead: data.metadata?.lead?.[props.lang] ?? '',
        speakerName: data.speaker?.name ?? '',
        speakerTitle: data.speaker?.title ?? '',
        speakerImage: data.speaker?.avatarUrl ?? '',
        learnTitle: data.metadata?.learn?.title[props.lang] ?? '',
        learnItems: data.metadata?.learn?.items.map((item) => item[props.lang]) ?? [],
      });
    },
    (error) => console.error('Fetching webinar data failed:', error.message),
  );
});
</script>

<template>
  <div>
    <section v-show="webinar.status === 'Planned'" class="container py-12">
      <header class="mb-6">
        <h1 v-if="webinar.name" class="font-h1 mb-8">Webinar: {{ webinar.name }}</h1>
        <p v-if="webinar.lead" class="lead">{{ webinar.lead }}</p>
      </header>

      <form ref="form" @submit.prevent="onSubmit">
        <div v-show="!feedback.success" class="grid grid-cols-1 items-start gap-6 md:grid-cols-5">
          <section class="white-box md:col-span-3">
            <div class="px-4 py-5 md:p-6">
              <div class="mb-6">
                <h3 class="font-h3">{{ m.webinar_form_title }}</h3>
                <p class="mt-1 text-sm text-gray-500">{{ m.webinar_form_subtitle }}</p>
              </div>
              <div class="grid grid-cols-2 gap-6">
                <div class="col-span-2 md:col-span-1">
                  <label for="firstName" class="label-uppercase mb-2"
                    >{{ m.webinar_first_name }} <span class="text-red-500" aria-label="required">*</span></label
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
                  <label for="lastName" class="label-uppercase mb-2">{{ m.webinar_last_name }} <span class="text-red-500" aria-label="required">*</span></label>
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
                  <label for="company" class="label-uppercase mb-2">{{ m.webinar_company }} <span class="text-red-500" aria-label="required">*</span></label>
                  <input
                    id="company"
                    v-model="submitData.company"
                    type="text"
                    name="company"
                    class="input-box block w-full"
                    maxlength="200"
                    required
                    aria-required="true"
                    @blur="markInvalid"
                  />
                </div>
                <div class="col-span-2">
                  <label for="email" class="label-uppercase mb-2">{{ m.webinar_email }} <span class="text-red-500" aria-label="required">*</span></label>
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
                  <p class="font-p mb-2 text-sm"><Checkbox v-model="acceptTerms" :label="m.webinar_accept_privacy" /></p>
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
                    data-umami-event="webinar-form"
                  >
                    <i :class="feedback.inProgress ? 'fa-spinner fa-spin' : 'fa-paper-plane'" class="fa-solid" aria-hidden="true"></i>
                    {{ m.webinar_submit }}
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

          <aside class="white-box md:col-span-2">
            <div class="px-4 py-5 md:p-6">
              <div class="space-y-8">
                <div>
                  <h3 class="font-h3 mb-6">{{ m.webinar_details_title }}</h3>
                  <ul role="list" class="space-y-5">
                    <li class="flex items-start">
                      <div class="mr-4 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-primary/10">
                        <i class="fa-solid fa-calendar text-primary" aria-hidden="true"></i>
                      </div>
                      <div>
                        <div class="mb-0.5 text-xs tracking-wide text-gray-500 uppercase">{{ m.webinar_date_label }}</div>
                        <p class="font-medium text-gray-900">
                          <time :datetime="webinar.dateStart ?? undefined">{{
                            webinar.dateStart ? formatBerlin(webinar.dateStart, lang, { dateStyle: 'long' }) : ''
                          }}</time>
                        </p>
                      </div>
                    </li>
                    <li class="flex items-start">
                      <div class="mr-4 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-primary/10">
                        <i class="fa-solid fa-clock text-primary" aria-hidden="true"></i>
                      </div>
                      <div>
                        <div class="mb-0.5 text-xs tracking-wide text-gray-500 uppercase">{{ m.webinar_time_label }}</div>
                        <p class="font-medium text-gray-900">
                          <time :datetime="webinar.dateStart ?? undefined">{{
                            webinar.dateStart ? formatBerlin(webinar.dateStart, lang, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }) : ''
                          }}</time>
                        </p>
                      </div>
                    </li>
                    <li class="flex items-start">
                      <div class="mr-4 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-primary/10">
                        <i class="fa-solid fa-globe text-primary" aria-hidden="true"></i>
                      </div>
                      <div>
                        <div class="mb-0.5 text-xs tracking-wide text-gray-500 uppercase">{{ m.webinar_language_label }}</div>
                        <p v-if="webinar.language" class="font-medium text-gray-900">{{ webinar.language }}</p>
                      </div>
                    </li>
                    <li v-if="webinar.speakerName && webinar.speakerImage" class="flex items-start">
                      <img class="mr-4 h-10 w-10 flex-shrink-0 rounded-full object-cover" :src="webinar.speakerImage" :alt="webinar.speakerName" />
                      <div>
                        <div class="mb-0.5 text-xs tracking-wide text-gray-500 uppercase">{{ m.webinar_speaker_label }}</div>
                        <p class="font-medium text-gray-900">{{ webinar.speakerName }}</p>
                        <p v-if="webinar.speakerTitle" class="text-sm text-gray-500">{{ webinar.speakerTitle }}</p>
                      </div>
                    </li>
                  </ul>
                </div>
                <hr class="border-gray-200" />
                <div v-if="webinar.learnItems.length">
                  <h3 class="font-h3 mb-6">{{ webinar.learnTitle }}</h3>
                  <ul role="list" class="fa-ul ml-7 space-y-4 text-sm lg:ml-8 lg:text-base">
                    <li v-for="item in webinar.learnItems" :key="item">
                      <span class="fa-li"><i class="fa-solid fa-check text-primary"></i></span>
                      <span>{{ item }}</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <div role="status">
          <section v-if="feedback.success" class="white-box">
            <div class="flex flex-col items-center justify-center gap-4 px-4 py-5 text-center md:min-h-110 md:p-6">
              <i class="fa-solid fa-check-circle text-7xl text-secondary" aria-hidden="true"></i>
              <h3 class="font-h3">{{ m.webinar_success_title }}</h3>
              <p class="font-p max-w-md text-gray-600">{{ m.webinar_success_message }}</p>
              <p class="inline-flex items-center gap-2 text-sm text-gray-500">
                <i class="fa-solid fa-envelope" aria-hidden="true"></i> {{ m.success_inbox_hint }}
              </p>
            </div>
          </section>
        </div>
      </form>
    </section>

    <section v-show="webinar.status && webinar.status !== 'Planned'" class="container py-12 text-center">
      <header class="mb-8">
        <h1 class="font-h1 mb-4">{{ m.webinar_none_title }}</h1>
        <p class="lead mx-auto max-w-2xl">{{ m.webinar_none_lead }}</p>
      </header>
      <NewsletterForm
        :api-base-url="apiBaseUrl"
        list-id="cryptomatorhub"
        :instruction="m.webinar_none_newsletter_instruction"
        :placeholder="m.hub_newsletter_email_placeholder"
        :subscribe-label="m.hub_newsletter_subscribe"
        :accept-label="m.accept_hub_newsletter_privacy"
        :success-emoji="successEmoji"
        :success-text="m.hub_newsletter_success"
        input-class="grow input-box rounded-r-none focus:border-secondary"
        button-class="btn-primary"
        umami-event="webinar-newsletter-form"
        :altcha-strings="altchaStrings"
      />
    </section>
  </div>
</template>
