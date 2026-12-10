<script setup lang="ts">
defineProps<{
  steps: string[];
  current: number;
  /** Whether a completed step can be revisited. */
  revisitable: boolean;
  title: string;
}>();

const emit = defineEmits<{ select: [index: number] }>();
</script>

<template>
  <nav class="flex items-center justify-center gap-6" aria-label="Progress">
    <p class="font-p text-sm text-gray-500 md:hidden">{{ title }}</p>
    <ol role="list" class="flex items-center gap-3 md:flex-col md:items-start md:gap-6">
      <li v-for="(step, index) in steps" :key="index">
        <a
          v-if="index < current && revisitable"
          href="#"
          class="group"
          :data-umami-event="`hub-managed-nav-step-${index + 1}`"
          @click.prevent="emit('select', index)"
        >
          <span class="flex items-center gap-3">
            <div class="relative flex h-5 w-5 shrink-0 items-center justify-center">
              <svg class="h-full w-full text-hub group-hover:text-dark" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path
                  fill-rule="evenodd"
                  d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
                  clip-rule="evenodd"
                />
              </svg>
            </div>
            <p class="font-p sr-only text-sm text-gray-500 group-hover:text-gray-900 md:not-sr-only">{{ step }}</p>
          </span>
        </a>
        <span v-else-if="index < current" class="flex items-center gap-3">
          <div class="relative flex h-5 w-5 shrink-0 items-center justify-center">
            <svg class="h-full w-full text-hub" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path
                fill-rule="evenodd"
                d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
                clip-rule="evenodd"
              />
            </svg>
          </div>
          <p class="font-p sr-only text-sm text-gray-500 md:not-sr-only">{{ step }}</p>
        </span>
        <div v-else-if="index === current" class="flex items-center gap-3" aria-current="step">
          <div class="relative flex h-5 w-5 shrink-0 items-center justify-center" aria-hidden="true">
            <span class="absolute h-4 w-4 rounded-full bg-hub/15"></span>
            <span class="relative block h-2 w-2 rounded-full bg-hub"></span>
          </div>
          <p class="font-p sr-only text-sm font-medium text-hub md:not-sr-only">{{ step }}</p>
        </div>
        <div v-else class="flex items-center gap-3">
          <div class="relative flex h-5 w-5 shrink-0 items-center justify-center" aria-hidden="true">
            <div class="h-2 w-2 rounded-full bg-gray-300"></div>
          </div>
          <p class="font-p sr-only text-sm text-gray-500 md:not-sr-only">{{ step }}</p>
        </div>
      </li>
    </ol>
  </nav>
</template>
