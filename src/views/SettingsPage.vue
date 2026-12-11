<script setup lang="ts">
import { computed, ref, watch, watchEffect } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import UserAvatar from '../components/UserAvatar.vue'
import ProfileForm from '../components/settings/ProfileForm.vue'
import AccountForm from '../components/settings/AccountForm.vue'
import LevelPanel from '../components/settings/LevelPanel.vue'
import { useAccount } from '../composables/useAccount'
import { loginHref, settingsHref, useRoute, userHref, type SettingsSection } from '../composables/useRoute'
import { useI18n } from '../i18n'
import type { IconName } from '../types'
import '../styles/markdown.css'
import '../styles/submit.css'
import '../styles/settings.css'

const props = defineProps<{ section: SettingsSection }>()

const { t } = useI18n()
const { id, self, ready } = useAccount()
const { replace } = useRoute()

// 设置页需要登录
watchEffect(() => {
  if (ready.value && !self.value) replace(loginHref(settingsHref(props.section)))
})

const sections = computed<{ id: SettingsSection; icon: IconName; label: string }[]>(() => [
  { id: 'profile', icon: 'user', label: t('setPublicProfile') },
  { id: 'account', icon: 'settings', label: t('setAccount') },
  { id: 'level', icon: 'award', label: t('level') },
])
const title = computed(() => sections.value.find((s) => s.id === props.section)!.label)

const flash = ref('')
watch(() => props.section, () => (flash.value = ''))
function showFlash(message: string) {
  flash.value = message
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
</script>

<template>
  <div v-if="self" class="settings-page">
    <header class="settings-head">
      <UserAvatar :handle="id" :size="48" />
      <div class="settings-head-text">
        <h1>
          <a :href="userHref(id)">{{ self.name }}</a>
          <span v-if="self.name !== id" class="muted"> ({{ id }})</span>
        </h1>
        <p class="muted">{{ t('personalAccount') }}</p>
      </div>
      <a :href="userHref(id)" class="btn">{{ t('goToProfile') }}</a>
    </header>

    <div class="settings-layout">
      <nav class="settings-nav" :aria-label="t('settings')">
        <a
          v-for="s in sections"
          :key="s.id"
          :href="settingsHref(s.id)"
          class="nav-item"
          :class="{ 'is-active': s.id === section }"
          :aria-current="s.id === section ? 'page' : undefined"
        >
          <span class="nav-item-label"><AppIcon :name="s.icon" size="sm" />{{ s.label }}</span>
        </a>
      </nav>

      <div class="settings-main">
        <div v-if="flash" class="flash flash-success settings-flash" role="status">
          <AppIcon name="check-circle" size="sm" />
          <span class="grow">{{ flash }}</span>
          <button type="button" class="flash-close" :aria-label="t('close')" @click="flash = ''"><AppIcon name="x" size="sm" /></button>
        </div>

        <h2 v-if="section === 'profile'" class="settings-title">{{ title }}</h2>
        <h2 v-else class="sr-only">{{ title }}</h2>
        <KeepAlive>
          <ProfileForm v-if="section === 'profile'" @flash="showFlash" />
          <AccountForm v-else-if="section === 'account'" @flash="showFlash" />
          <LevelPanel v-else />
        </KeepAlive>
      </div>
    </div>
  </div>
</template>
