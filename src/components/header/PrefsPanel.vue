<script setup lang="ts">
import AppIcon from '../AppIcon.vue'
import FlagIcon from '../FlagIcon.vue'
import { LANGS, useI18n } from '../../i18n'
import { useTheme } from '../../composables/useTheme'
import type { IconName, ThemeMode } from '../../types'

/** 小屏：语言与主题从顶栏收进菜单，以分段按钮呈现 */
const { lang, t } = useI18n()
const { mode, setMode } = useTheme()
const THEMES: { id: ThemeMode; icon: IconName; key: 'themeOptSystem' | 'themeOptLight' | 'themeOptDark' }[] = [
  { id: 'system', icon: 'monitor', key: 'themeOptSystem' },
  { id: 'light', icon: 'sun', key: 'themeOptLight' },
  { id: 'dark', icon: 'moon', key: 'themeOptDark' },
]
</script>

<template>
  <div class="prefs-panel">
    <div class="prefs-row" role="radiogroup" :aria-label="t('switchLang')">
      <button
        v-for="l in LANGS"
        :key="l.code"
        type="button"
        role="radio"
        class="prefs-opt"
        :aria-checked="l.code === lang"
        :title="l.label"
        @click="lang = l.code"
      >
        <FlagIcon :lang="l.code" /><span class="mono">{{ l.code.toUpperCase() }}</span>
      </button>
    </div>
    <div class="prefs-row" role="radiogroup" :aria-label="t('prefTheme')">
      <button
        v-for="m in THEMES"
        :key="m.id"
        type="button"
        role="radio"
        class="prefs-opt"
        :aria-checked="mode === m.id"
        :title="t(m.key)"
        :aria-label="t(m.key)"
        @click="setMode(m.id)"
      >
        <AppIcon :name="m.icon" size="sm" />
      </button>
    </div>
  </div>
</template>
