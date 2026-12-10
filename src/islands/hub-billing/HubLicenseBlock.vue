<script setup lang="ts">
defineProps<{
  token: string | null;
  returnUrl: string | null;
  needsTokenRefresh: boolean;
  inProgress: boolean;
  m: Record<string, string>;
}>();

const emit = defineEmits<{ retry: []; transfer: [] }>();
</script>

<template>
  <div>
    <h2 class="font-h2 mb-4 mt-12">
      {{ m.hub_billing_manage_license_key_title }}
    </h2>
    <p class="font-p mb-4">
      {{ m.hub_billing_manage_license_key_instruction }}
    </p>
    <textarea :value="token ?? ''" :aria-label="m.hub_billing_manage_license_key_title" class="input-box w-full text-sm md:text-base leading-relaxed break-all" rows="6" readonly></textarea>
    <button v-if="!token && !needsTokenRefresh" type="button" :disabled="inProgress" class="btn btn-hub text-center w-full md:w-64 mt-4" @click="emit('retry')">
      {{ m.hub_billing_manage_license_key_retry_action }}
    </button>
    <button v-if="token && returnUrl" type="button" :disabled="inProgress" class="btn btn-hub text-center w-full md:w-64 mt-4" @click="emit('transfer')">
      {{ m.hub_billing_manage_license_key_transfer_action }}
    </button>
    <p v-if="needsTokenRefresh && inProgress" class="text-sm text-gray-600 mt-4">
      <i class="fa-solid fa-spinner fa-spin"></i>
      {{ m.hub_billing_manage_license_key_loading_description }}
    </p>
  </div>
</template>
