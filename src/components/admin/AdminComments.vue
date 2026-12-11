<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppIcon from '../AppIcon.vue'
import UserAvatar from '../UserAvatar.vue'
import AdminPager from './AdminPager.vue'
import { PROJECTS } from '../../data/projects'
import { adminHref, projectHref, useRoute, userHref } from '../../composables/useRoute'
import { useI18n } from '../../i18n'
import { api } from '../../utils/api'
import { apiMessage } from '../../utils/apiMessage'
import { DEVICE_INFO, geoName } from '../../utils/geo'
import type { Device } from '../../../shared/geo'

interface AdminComment {
  id: number
  projectId: number
  parentId: number | null
  body: string
  createdAt: string
  author: { handle: string; name: string; avatarUrl: string | null; banned: boolean }
  geo: { country: string; region: string }
  device: Device
  likes: number
  replies: number
}
interface Page { comments: AdminComment[]; total: number; page: number; pageSize: number }

const emit = defineEmits<{ flash: [{ kind: 'success' | 'danger'; text: string }] }>()

const { t, lang, formatRelative } = useI18n()
const { query, navigate } = useRoute()

const q = computed(() => query.value.get('q') ?? '')
const user = computed(() => query.value.get('user') ?? '')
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
    const params = new URLSearchParams({ q: q.value, user: user.value, page: String(page.value) })
    const res = await api<Page>('GET', `/api/admin/comments?${params}`)
    if (my === seq) data.value = res
  } catch (e) {
    if (my === seq) error.value = apiMessage(e, t)
  } finally {
    if (my === seq) loading.value = false
  }
}
watch([q, user, page], load, { immediate: true })

const pageHref = (p: number) => adminHref('comments', { q: q.value, user: user.value, page: p > 1 ? String(p) : '' })
const search = () => navigate(adminHref('comments', { q: input.value.trim(), user: user.value }))

const projectTitle = (id: number) => PROJECTS.find((p) => p.id === id)?.title ?? `#${id}`
const place = (c: AdminComment) => geoName(c.geo, lang.value) || t('geoUnknown')

const busy = ref<number | null>(null)
async function remove(c: AdminComment) {
  const msg = c.replies ? t('deleteCommentConfirmReplies', { n: c.replies }) : t('deleteCommentConfirm')
  if (!confirm(msg)) return
  busy.value = c.id
  try {
    await api('DELETE', `/api/admin/comments/${c.id}`)
    emit('flash', { kind: 'success', text: t('adminCommentDeleted') })
    await load()
  } catch (e) {
    emit('flash', { kind: 'danger', text: apiMessage(e, t) })
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <form class="admin-toolbar" role="search" @submit.prevent="search">
    <input v-model="input" type="search" class="input" :placeholder="t('adminSearchComments')" :aria-label="t('adminSearchComments')" maxlength="100" />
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
      <span v-if="user" class="filter-pill">
        {{ t('adminFilterUser', { user }) }}
        <a :href="adminHref('comments', { q })" :aria-label="t('adminClearFilter')">×</a>
      </span>
      <a v-if="q || user" :href="adminHref('comments')">{{ t('adminClearFilter') }}</a>
    </p>
    <div class="box admin-list" :class="{ 'is-stale': loading }">
      <div v-if="!data.comments.length" class="admin-empty muted">{{ t('adminEmpty') }}</div>
      <article v-for="c in data.comments" :key="c.id" class="admin-row admin-comment">
        <UserAvatar :handle="c.author.handle" :src="c.author.avatarUrl" :size="32" />
        <div class="admin-comment-main">
          <div class="admin-user-name">
            <a :href="userHref(c.author.handle)"><strong>{{ c.author.handle }}</strong></a>
            <span v-if="c.author.banned" class="label label-danger">{{ t('adminBanned') }}</span>
            <span v-if="c.parentId" class="label">{{ t('reply') }}</span>
            <span class="muted">·</span>
            <time class="muted" :datetime="c.createdAt" :title="new Date(c.createdAt).toLocaleString()">{{ formatRelative(c.createdAt) }}</time>
          </div>
          <p class="admin-comment-body">{{ c.body }}</p>
          <div class="admin-meta muted">
            <a :href="projectHref(c.projectId)" class="truncate"><AppIcon name="repo" size="sm" />{{ projectTitle(c.projectId) }}</a>
            <a v-if="!user" :href="adminHref('comments', { user: c.author.handle })">{{ t('adminOnlyUser') }}</a>
            <span><AppIcon name="map-pin" size="sm" />{{ place(c) }}</span>
            <span v-if="c.device"><AppIcon :name="DEVICE_INFO[c.device].icon" size="sm" />{{ DEVICE_INFO[c.device].label }}</span>
            <span><AppIcon name="heart" size="sm" />{{ c.likes }}</span>
            <span v-if="c.replies"><AppIcon name="reply" size="sm" />{{ t('adminRepliesCount', { n: c.replies }) }}</span>
          </div>
        </div>
        <button type="button" class="btn admin-btn-danger" :disabled="busy === c.id" @click="remove(c)">
          <AppIcon name="trash" size="sm" />{{ t('deleteComment') }}
        </button>
      </article>
    </div>
    <AdminPager :page="data.page" :total="data.total" :page-size="data.pageSize" :href="pageHref" />
  </template>

  <div v-else class="box admin-list is-loading" aria-busy="true" />
</template>
