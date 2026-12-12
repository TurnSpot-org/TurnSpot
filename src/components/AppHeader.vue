<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import FlagIcon from './FlagIcon.vue'
import { LANGS, useI18n } from '../i18n'
import { useTheme } from '../composables/useTheme'
import { useDropdown } from '../composables/useDropdown'
import CreateMenu from './header/CreateMenu.vue'
import InboxMenu from './header/InboxMenu.vue'
import PrefsPanel from './header/PrefsPanel.vue'
import { HOME_HREF, MY_SUBMISSIONS_HREF, SIGNUP_HREF, loginHref, settingsHref, useRoute, userHref } from '../composables/useRoute'
import { useAccount } from '../composables/useAccount'
import type { IconName, Lang, ThemeMode } from '../types'

defineProps<{ query: string }>()
defineEmits<{ openSearch: [] }>()

const { lang, t } = useI18n()
const { mode, cycle } = useTheme()
const { id: me, self, ready, logout } = useAccount()
const { route, navigate } = useRoute()
/** 登录后回到当前页面（登录/注册页本身除外） */
const loginLink = computed(() => {
  const name = route.value.name
  return loginHref(name === 'login' || name === 'signup' ? undefined : location.hash)
})

function goToMySubmissions(event: MouseEvent) {
  userMenu.close()
  if (location.hash !== MY_SUBMISSIONS_HREF) return
  event.preventDefault()
  document.getElementById('my-submissions')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

async function signOut() {
  userMenu.close()
  await logout()
  navigate(HOME_HREF)
}

const langRoot = ref<HTMLElement | null>(null)
const userRoot = ref<HTMLElement | null>(null)
const moreRoot = ref<HTMLElement | null>(null)
const langMenu = useDropdown(langRoot)
const userMenu = useDropdown(userRoot)
const moreMenu = useDropdown(moreRoot)

const themeIcon: Record<ThemeMode, IconName> = { system: 'monitor', light: 'sun', dark: 'moon' }
const themeTitle = computed(() =>
  t(mode.value === 'system' ? 'themeSystem' : mode.value === 'light' ? 'themeLight' : 'themeDark'),
)
// 切换主题时让图标重新挂载以播放旋入动画
const themeAnimKey = ref(0)
function onThemeClick() {
  cycle()
  themeAnimKey.value++
}

function pickLang(code: Lang) {
  lang.value = code
  langMenu.close()
}
function toggleLang() {
  userMenu.close()
  langMenu.toggle()
}
function toggleUser() {
  langMenu.close()
  userMenu.toggle()
}
</script>

<template>
  <header class="site-header">
    <div class="header-inner">
      <a :href="HOME_HREF" class="brand">
        <svg class="brand-logo" viewBox="0 0 40 40" aria-hidden="true">
          <rect class="logo-bg" x="0.5" y="0.5" width="39" height="39" rx="8.5" stroke-width="1" />
          <rect class="logo-outline" x="6" y="7" width="12" height="6" rx="3" fill="none" stroke-width="1.4" />
          <rect class="logo-fill" x="6" y="17" width="21" height="6" rx="3" />
          <rect class="logo-fill" x="6" y="27" width="28" height="6" rx="3" />
        </svg>
        <span class="brand-text">
          <span class="brand-name">TurnSpot</span>
          <Transition name="fade" mode="out-in">
            <span :key="lang" class="brand-sub">{{ t('brandSub') }}</span>
          </Transition>
        </span>
      </a>

      <div class="header-actions">
        <button type="button" class="search-trigger" :class="{ 'has-query': query }" @click="$emit('openSearch')">
          <span class="search-trigger-label">
            <AppIcon name="search" />
            <span class="truncate search-trigger-text">{{ query || t('searchPlaceholder') }}</span>
          </span>
          <kbd class="kbd">/</kbd>
        </button>

        <div ref="langRoot" class="menu-wrap header-lang">
          <button
            type="button"
            class="btn"
            :title="t('switchLang')"
            aria-haspopup="menu"
            :aria-expanded="langMenu.open.value"
            @click="toggleLang"
          >
            <FlagIcon :lang="lang" />
            <span class="mono">{{ lang.toUpperCase() }}</span>
            <AppIcon name="chevron-down" size="sm" class="muted" />
          </button>
          <Transition name="dropdown">
            <div v-if="langMenu.open.value" class="dropdown" role="menu">
              <button
                v-for="l in LANGS"
                :key="l.code"
                type="button"
                role="menuitemradio"
                class="dropdown-item"
                :aria-checked="l.code === lang"
                @click="pickLang(l.code)"
              >
                <span class="grow"><FlagIcon :lang="l.code" />{{ l.label }}</span>
                <AppIcon name="check" size="sm" class="check" />
              </button>
            </div>
          </Transition>
        </div>

        <button type="button" class="btn btn-icon header-theme" :title="themeTitle" :aria-label="themeTitle" @click="onThemeClick">
          <AppIcon :key="themeAnimKey" :name="themeIcon[mode]" :class="{ 'icon-pop': themeAnimKey > 0 }" />
        </button>

        <template v-if="!ready" />
        <template v-else-if="!self">
          <a :href="loginLink" class="btn">{{ t('signIn') }}</a>
          <a :href="SIGNUP_HREF" class="btn btn-primary">{{ t('signUp') }}</a>
          <!-- 小屏：语言与主题收进「更多」 -->
          <div ref="moreRoot" class="menu-wrap header-more">
            <button
              type="button"
              class="btn btn-icon"
              :title="t('moreOptions')"
              :aria-label="t('moreOptions')"
              aria-haspopup="menu"
              :aria-expanded="moreMenu.open.value"
              @click="moreMenu.toggle()"
            >
              <AppIcon name="more-horizontal" />
            </button>
            <Transition name="dropdown">
              <div v-if="moreMenu.open.value" class="dropdown dropdown-more"><PrefsPanel /></div>
            </Transition>
          </div>
        </template>
        <template v-else>
        <CreateMenu />
        <InboxMenu />

        <div ref="userRoot" class="menu-wrap">
          <button
            type="button"
            class="avatar"
            aria-haspopup="menu"
            :aria-expanded="userMenu.open.value"
            :aria-label="me"
            @click="toggleUser"
          >
            <img v-if="self.avatarUrl" :src="self.avatarUrl" alt="" class="avatar-img" />
            <template v-else>{{ me.slice(0, 2).toUpperCase() }}</template>
          </button>
          <Transition name="dropdown">
            <div v-if="userMenu.open.value" class="dropdown dropdown-user" role="menu">
              <div class="dropdown-head">
                <strong>{{ me }}</strong>
                <span v-if="self.name !== me" class="muted">{{ self.name }}</span>
              </div>
              <a :href="userHref(me)" role="menuitem" class="dropdown-item" @click="userMenu.close()"><AppIcon name="user" size="sm" class="muted" />{{ t('profile') }}</a>
              <a :href="userHref(me, 'projects')" role="menuitem" class="dropdown-item" @click="userMenu.close()"><AppIcon name="repo" size="sm" class="muted" />{{ t('myProjects') }}</a>
              <a :href="userHref(me, 'favorites')" role="menuitem" class="dropdown-item" @click="userMenu.close()"><AppIcon name="bookmark" size="sm" class="muted" />{{ t('myFavorites') }}</a>
              <a :href="MY_SUBMISSIONS_HREF" role="menuitem" class="dropdown-item" @click="goToMySubmissions"><AppIcon name="inbox" size="sm" class="muted" />{{ t('subMine') }}</a>
              <a :href="settingsHref()" role="menuitem" class="dropdown-item" @click="userMenu.close()"><AppIcon name="settings" size="sm" class="muted" />{{ t('settings') }}</a>
              <div class="dropdown-divider prefs-mobile" />
              <PrefsPanel class="prefs-mobile" />
              <div class="dropdown-divider" />
              <button type="button" role="menuitem" class="dropdown-item danger" @click="signOut"><AppIcon name="log-out" size="sm" />{{ t('logout') }}</button>
            </div>
          </Transition>
        </div>
        </template>
      </div>
    </div>
  </header>
</template>
