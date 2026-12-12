<script setup lang="ts">
import { computed, ref, watch, watchEffect } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import AdminUsers from '../components/admin/AdminUsers.vue'
import AdminComments from '../components/admin/AdminComments.vue'
import AdminSubmissions from '../components/admin/AdminSubmissions.vue'
import AdminSchedule from '../components/admin/AdminSchedule.vue'
import { useAccount } from '../composables/useAccount'
import { adminHref, loginHref, useRoute, type AdminSection } from '../composables/useRoute'
import { useI18n, type MessageKey } from '../i18n'
import { api } from '../utils/api'
import { apiMessage } from '../utils/apiMessage'
import type { IconName } from '../types'
import '../styles/submit.css'
import '../styles/settings.css'
import '../styles/admin.css'

const props = defineProps<{ section: AdminSection }>()

const { t, formatCompact } = useI18n()
const { me, ready } = useAccount()
const { replace } = useRoute()

watchEffect(() => {
  if (ready.value && !me.value) replace(loginHref(adminHref(props.section)))
})

const sections = computed<{ id: AdminSection; icon: IconName; label: string; count?: number }[]>(() => [
  { id: 'overview', icon: 'bar-chart', label: t('adminOverview') },
  { id: 'submissions', icon: 'repo', label: t('adminProjects'), count: stats.value?.pendingProjects || undefined },
  { id: 'posts', icon: 'file-text', label: t('adminPosts'), count: stats.value?.pendingPosts || undefined },
  { id: 'schedule', icon: 'calendar-days', label: t('adminSchedule') },
  { id: 'users', icon: 'user', label: t('adminUsers') },
  { id: 'comments', icon: 'message', label: t('adminComments') },
])
const title = computed(() => sections.value.find((s) => s.id === props.section)!.label)

// ---------- 概览 ----------
interface Stats { pendingSubmissions: number; pendingProjects: number; pendingPosts: number; users: number; usersWeek: number; banned: number; comments: number; commentsWeek: number; activeSessions: number }
const stats = ref<Stats | null>(null)
const statsError = ref('')

async function loadStats() {
  statsError.value = ''
  try {
    stats.value = await api<Stats>('GET', '/api/admin/stats')
  } catch (e) {
    statsError.value = apiMessage(e, t)
  }
}
// 概览与待审数（侧栏角标）都来自 stats
watch(
  () => !!me.value?.admin,
  (admin) => admin && loadStats(),
  { immediate: true },
)
watch(() => props.section, (s) => s === 'overview' && me.value?.admin && loadStats())

const tiles = computed(() => {
  const s = stats.value
  if (!s) return []
  const list: { label: MessageKey; value: number; delta?: number; note?: MessageKey; href?: string }[] = [
    { label: 'statPendingProjects', value: s.pendingProjects, href: adminHref('submissions') },
    { label: 'statPendingPosts', value: s.pendingPosts, href: adminHref('posts') },
    { label: 'statUsers', value: s.users, delta: s.usersWeek, href: adminHref('users') },
    { label: 'statComments', value: s.comments, delta: s.commentsWeek, href: adminHref('comments') },
    { label: 'statActive', value: s.activeSessions, note: 'statActiveNote' },
    { label: 'statBanned', value: s.banned },
  ]
  return list
})

const flash = ref<{ kind: 'success' | 'danger'; text: string } | null>(null)
watch(() => props.section, () => (flash.value = null))
</script>

<template>
  <div v-if="me && !me.admin" class="admin-denied">
    <AppIcon name="shield" />
    <h1>{{ t('adminForbidden') }}</h1>
    <p class="muted">{{ t('adminForbiddenSub') }}</p>
  </div>

  <div v-else-if="me" class="settings-page admin-page">
    <header class="settings-head">
      <span class="admin-mark"><AppIcon name="shield" /></span>
      <div class="settings-head-text">
        <h1>{{ t('adminConsole') }}</h1>
        <p class="muted">TurnSpot</p>
      </div>
    </header>

    <div class="settings-layout">
      <nav class="settings-nav" :aria-label="t('adminConsole')">
        <a
          v-for="s in sections"
          :key="s.id"
          :href="adminHref(s.id)"
          class="nav-item"
          :class="{ 'is-active': s.id === section }"
          :aria-current="s.id === section ? 'page' : undefined"
        >
          <span class="nav-item-label"><AppIcon :name="s.icon" size="sm" />{{ s.label }}</span>
          <span v-if="s.count" class="count" :aria-label="t('adminPendingCount', { n: s.count })">{{ s.count }}</span>
        </a>
      </nav>

      <div class="settings-main">
        <div v-if="flash" class="flash settings-flash" :class="`flash-${flash.kind}`" role="status">
          <AppIcon :name="flash.kind === 'success' ? 'check-circle' : 'alert'" size="sm" />
          <span class="grow">{{ flash.text }}</span>
          <button type="button" class="flash-close" :aria-label="t('close')" @click="flash = null"><AppIcon name="x" size="sm" /></button>
        </div>

        <h2 class="settings-title">{{ title }}</h2>

        <template v-if="section === 'overview'">
          <div v-if="statsError" class="flash flash-danger admin-load-error" role="alert">
            <AppIcon name="alert" size="sm" />
            <span class="grow">{{ statsError }}</span>
            <button type="button" class="btn" @click="loadStats">{{ t('retry') }}</button>
          </div>
          <dl v-else class="stat-grid" :aria-busy="!stats">
            <div v-for="tile in tiles" :key="tile.label" class="stat-tile">
              <dt>{{ t(tile.label) }}</dt>
              <dd class="stat-value">
                <a v-if="tile.href" :href="tile.href" :title="String(tile.value)">{{ formatCompact(tile.value) }}</a>
                <span v-else :title="String(tile.value)">{{ formatCompact(tile.value) }}</span>
              </dd>
              <dd v-if="tile.delta !== undefined" class="stat-delta">{{ t('thisWeek', { n: tile.delta }) }}</dd>
              <dd v-else-if="tile.note" class="stat-delta">{{ t(tile.note) }}</dd>
            </div>
            <template v-if="!stats">
              <div v-for="i in 6" :key="i" class="stat-tile is-loading" aria-hidden="true" />
            </template>
          </dl>
        </template>
        <AdminSubmissions
          v-else-if="section === 'submissions' || section === 'posts'"
          :key="section"
          :lane="section === 'posts' ? 'post' : 'project'"
          @flash="flash = $event"
          @reviewed="loadStats"
        />
        <AdminSchedule v-else-if="section === 'schedule'" @flash="flash = $event" />
        <AdminUsers v-else-if="section === 'users'" @flash="flash = $event" />
        <AdminComments v-else @flash="flash = $event" />
      </div>
    </div>
  </div>
</template>
