<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from '../i18n'
import { legalHref } from '../composables/useRoute'
import { readStorage, writeStorage } from '../utils/storage'

const KEY = 'ts:cookie-notice'
const { t } = useI18n()
const visible = ref(!readStorage<boolean>(KEY, false))

function dismiss() {
  writeStorage(KEY, true)
  visible.value = false
}
</script>

<template>
  <Transition name="cookie-notice">
    <section v-if="visible" class="cookie-notice" role="region" :aria-label="t('cookieTitle')">
      <svg class="ic cookie-ic" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="7"/>
        <line x1="8" y1="11" x2="8" y2="8"/>
        <line x1="8" y1="5.5" x2="8" y2="6"/>
      </svg>
      <p>
        {{ t('cookieBody') }}
        <a :href="legalHref('privacy')">{{ t('cookieMore') }}</a>
      </p>
      <button type="button" class="btn btn-primary" @click="dismiss">{{ t('cookieOk') }}</button>
    </section>
  </Transition>
</template>
