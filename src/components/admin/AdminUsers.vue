<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppIcon from '../AppIcon.vue'
import UserAvatar from '../UserAvatar.vue'
import AdminPager from './AdminPager.vue'
import LevelBadge from '../LevelBadge.vue'
import { adminHref, useRoute, userHref } from '../../composables/useRoute'
import { useI18n } from '../../i18n'
import { api } from '../../utils/api'
import { apiMessage } from '../../utils/apiMessage'

interface AdminUser {
  id: number
  handle: string
  name: string
  avatarUrl: string | null
  githubId: number
  githubLogin: string
  createdAt: number
  bannedAt: number | null
  xp: number
  admin: boolean
  comments: number
}
interface Page { users: AdminUser[]; total: number; page: number; pageSize: number }

const emit = defineEmits<{ flash: [{ kind: 'success' | 'danger'; text: string }] }>()

const { t, formatRelative } = useI18n()
const { query, navigate } = useRoute()

// 搜索条件与页码保存在地址栏，便于返回与分享
const q = computed(() => query.value.get('q') ?? '')
const page = computed(() => Math.max(1, Number(query.value.get('page')) || 1))
const input = ref(q.value)
watch(q, (v) => (input.value = v))
watch(page, () => window.scrollTo({ top: 0 }))

const data = ref<Page | null>(null)
const loading = ref(false)
const error = ref('')
let seq = 0

async function load() {
  const my = ++seq
  loading.value = true
  error.value = ''
  try {
    const params = new URLSearchParams({ q: q.value, page: String(page.value) })
    const res = await api<Page>('GET', `/api/admin/users?${params}`)
    if (my === seq) data.value = res
  } catch (e) {
    if (my === seq) error.value = apiMessage(e, t)
  } finally {
    if (my === seq) loading.value = false
  }
}
watch([q, page], load, { immediate: true })

const pageHref = (p: number) => adminHref('users', { q: q.value, page: p > 1 ? String(p) : '' })
const search = () => navigate(adminHref('users', { q: input.value.trim() }))

const busy = ref<number | null>(null)
async function setBan(u: AdminUser, ban: boolean) {
  if (!confirm(t(ban ? 'adminBanConfirm' : 'adminUnbanConfirm', { user: u.handle }))) return
  busy.value = u.id
  try {
    const res = await api<{ bannedAt: number | null }>(ban ? 'PUT' : 'DELETE', `/api/admin/users/${u.id}/ban`)
    u.bannedAt = res.bannedAt
    emit('flash', { kind: 'success', text: t(ban ? 'adminBannedDone' : 'adminUnbannedDone', { user: u.handle }) })
  } catch (e) {
    emit('flash', { kind: 'danger', text: apiMessage(e, t) })
  } finally {
    busy.value = null
  }
}

const joined = (ms: number) => formatRelative(new Date(ms).toISOString())
const fullDate = (ms: number) => new Date(ms).toLocaleString()
</script>

<template>
  <form class="admin-toolbar" role="search" @submit.prevent="search">
    <input v-model="input" type="search" class="input" :placeholder="t('adminSearchUsers')" :aria-label="t('adminSearchUsers')" maxlength="100" />
    <button type="submit" class="btn">{{ t('adminSearch') }}</button>
  </form>

  <div v-if="error" class="flash flash-danger admin-load-error" role="alert">
    <AppIcon name="alert" size="sm" />
    <span class="grow">{{ error }}</span>
    <button type="button" class="btn" @click="load">{{ t('retry') }}</button>
  </div>

  <template v-else-if="data">
    <p class="admin-count muted">
      {{ t('adminTotal', { n: data.total }) }}
      <a v-if="q" :href="adminHref('users')">{{ t('adminClearFilter') }}</a>
    </p>
    <div class="box admin-list" :class="{ 'is-stale': loading }">
      <div v-if="!data.users.length" class="admin-empty muted">{{ t('adminEmpty') }}</div>
      <div v-for="u in data.users" :key="u.id" class="admin-row admin-user">
        <UserAvatar :handle="u.handle" :src="u.avatarUrl" :size="32" />
        <div class="admin-user-main">
          <div class="admin-user-name">
            <a :href="userHref(u.handle)"><strong>{{ u.handle }}</strong></a>
            <span v-if="u.name && u.name !== u.handle" class="muted">{{ u.name }}</span>
            <LevelBadge :xp="u.xp" />
            <span v-if="u.admin" class="label">{{ t('adminRoleAdmin') }}</span>
            <span v-if="u.bannedAt" class="label label-danger">{{ t('adminBanned') }}</span>
          </div>
          <div class="admin-meta muted">
            <a :href="`https://github.com/${u.githubLogin}`" target="_blank" rel="noopener noreferrer"><AppIcon name="brand-github" size="sm" />{{ u.githubLogin }}</a>
            <span class="mono">#{{ u.githubId }}</span>
            <span :title="fullDate(u.createdAt)">{{ t('adminJoined', { d: joined(u.createdAt) }) }}</span>
            <a v-if="u.comments" :href="adminHref('comments', { user: u.handle })"><AppIcon name="message" size="sm" />{{ t('adminCommentsCount', { n: u.comments }) }}</a>
            <span v-else><AppIcon name="message" size="sm" />{{ t('adminCommentsCount', { n: 0 }) }}</span>
          </div>
        </div>
        <template v-if="!u.admin">
          <button v-if="u.bannedAt" type="button" class="btn" :disabled="busy === u.id" @click="setBan(u, false)">{{ t('adminUnban') }}</button>
          <button v-else type="button" class="btn admin-btn-danger" :disabled="busy === u.id" @click="setBan(u, true)">{{ t('adminBan') }}</button>
        </template>
      </div>
    </div>
    <AdminPager :page="data.page" :total="data.total" :page-size="data.pageSize" :href="pageHref" />
  </template>

  <div v-else class="box admin-list is-loading" aria-busy="true" />
</template>
