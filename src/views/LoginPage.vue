<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import { useAccount } from '../composables/useAccount'
import { SIGNUP_HREF, safeNext, useRoute } from '../composables/useRoute'
import { useI18n, type MessageKey } from '../i18n'
import '../styles/auth.css'

const { t } = useI18n()
const { query, navigate } = useRoute()
const { me, ready } = useAccount()

const next = computed(() => safeNext(query.value.get('next')))
const error = computed(() => {
  const code = query.value.get('error')
  return code && ['oauth_denied', 'oauth_failed', 'oauth_state', 'account_banned'].includes(code) ? t(`err_${code}` as MessageKey) : ''
})
const authorizeUrl = computed(() => `/api/auth/github?intent=login&next=${encodeURIComponent('/' + next.value)}`)

watchEffect(() => {
  if (ready.value && me.value) navigate(next.value)
})
</script>

<template>
  <div class="auth-page">
    <header class="auth-head">
      <svg class="auth-logo" viewBox="0 0 40 40" aria-hidden="true">
        <rect class="logo-bg" x="0.5" y="0.5" width="39" height="39" rx="8.5" stroke-width="1" />
        <rect class="logo-outline" x="6" y="7" width="12" height="6" rx="3" fill="none" stroke-width="1.4" />
        <rect class="logo-fill" x="6" y="17" width="21" height="6" rx="3" />
        <rect class="logo-fill" x="6" y="27" width="28" height="6" rx="3" />
      </svg>
      <h1>{{ t('signInTitle') }}</h1>
    </header>

    <div v-if="error" class="flash flash-danger auth-flash" role="alert"><AppIcon name="alert" size="sm" />{{ error }}</div>

    <div class="auth-box">
      <a :href="authorizeUrl" class="btn btn-github btn-block">
        <svg class="gh-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z" /></svg>
        {{ t('signInWithGithub') }}
      </a>
      <p class="note auth-note">{{ t('signInNote') }}</p>
    </div>

    <p class="auth-switch">{{ t('noAccount') }} <a :href="SIGNUP_HREF">{{ t('createAccount') }}</a></p>
  </div>
</template>
