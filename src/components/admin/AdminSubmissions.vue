<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import AppIcon from '../AppIcon.vue'
import UserAvatar from '../UserAvatar.vue'
import LevelBadge from '../LevelBadge.vue'
import AdminPager from './AdminPager.vue'
import { adminHref, projectHref, useRoute, userHref } from '../../composables/useRoute'
import { loadProjects } from '../../composables/useProjects'
import { useI18n } from '../../i18n'
import { api } from '../../utils/api'
import { apiMessage } from '../../utils/apiMessage'
import { renderMarkdown } from '../../utils/markdown'
import { SUBMIT_LIMITS } from '../../../shared/rules'
import type { Submission, SubmissionStatus } from '../../types'
import '../../styles/markdown.css'

type Author = { handle: string; name: string; avatarUrl: string | null; xp: number }
/** shelved：在冷宫中（仍为待审，投稿人看到「审核中」） */
type Row = Submission & { author: Author; shelved: boolean }
/** 管理端列表：在投稿状态之外多一个「冷宫」 */
type Tab = SubmissionStatus | 'shelved'
type Detail = Row & { body: string; reviewer: string | null }
interface Page { submissions: Row[]; total: number; page: number; pageSize: number }

/** project：项目（GitHub 导入 / Markdown 介绍）；post：独立文章 */
const props = defineProps<{ lane: 'project' | 'post' }>()
const emit = defineEmits<{ flash: [{ kind: 'success' | 'danger'; text: string }]; reviewed: [] }>()

const { t, formatRelative, formatDay } = useI18n()
const { query, navigate } = useRoute()

const STATUSES: { id: Tab; label: 'subPending' | 'adminShelved' | 'subApproved' | 'subRejected' | 'subRemoved' }[] = [
  { id: 'pending', label: 'subPending' },
  { id: 'shelved', label: 'adminShelved' },
  { id: 'approved', label: 'subApproved' },
  { id: 'rejected', label: 'subRejected' },
  { id: 'removed', label: 'subRemoved' },
]
/** 已过审、排队待公开 */
const isScheduled = (s: Submission) => !!s.publishAt && Date.parse(s.publishAt) > Date.now()
const KIND_LABEL = { repo: 'subKindRepo', article: 'subKindArticle', post: 'subKindPost' } as const

const status = computed<Tab>(() => {
  const s = query.value.get('status')
  return s === 'shelved' || s === 'approved' || s === 'rejected' || s === 'removed' ? s : 'pending'
})
const q = computed(() => query.value.get('q') ?? '')
const page = computed(() => Math.max(1, Number(query.value.get('page')) || 1))
const input = ref(q.value)
watch(q, (v) => (input.value = v))
watch(page, () => window.scrollTo({ top: 0 }))

const hrefFor = (p: { status?: Tab; q?: string; page?: number }) => {
  const st = p.status ?? status.value
  return adminHref(props.lane === 'post' ? 'posts' : 'submissions', {
    status: st === 'pending' ? '' : st,
    q: p.q ?? q.value,
    page: p.page && p.page > 1 ? String(p.page) : '',
  })
}
const search = () => navigate(hrefFor({ q: input.value.trim() }))

const data = ref<Page | null>(null)
const open = ref<number | null>(null)
const detail = ref<Detail | null>(null)
const detailError = ref('')
const loading = ref(false)
const error = ref('')
let seq = 0

async function load() {
  const my = ++seq
  loading.value = true
  error.value = ''
  try {
    const params = new URLSearchParams({ status: status.value, lane: props.lane, q: q.value, page: String(page.value) })
    const res = await api<Page>('GET', `/api/admin/submissions?${params}`)
    if (my === seq) data.value = res
  } catch (e) {
    if (my === seq) error.value = apiMessage(e, t)
  } finally {
    if (my === seq) loading.value = false
  }
}
watch([status, q, page], () => {
  open.value = null
  load()
}, { immediate: true })

// ---------- 展开详情 ----------

async function toggle(s: Row) {
  rejecting.value = false
  if (open.value === s.id) return void (open.value = null)
  open.value = s.id
  detail.value = null
  detailError.value = ''
  try {
    const r = await api<{ submission: Detail }>('GET', `/api/admin/submissions/${s.id}`)
    if (open.value === s.id) detail.value = r.submission
  } catch (e) {
    if (open.value === s.id) detailError.value = apiMessage(e, t)
  }
}

const bodyHtml = computed(() => (detail.value?.body ? renderMarkdown(detail.value.body, { embeds: 'link' }).html : ''))

// ---------- 审核 ----------
const busy = ref(false)
const rejecting = ref(false)
const note = ref('')

function startReject(id: number) {
  rejecting.value = true
  note.value = ''
  nextTick(() => document.getElementById(`reject-note-${id}`)?.focus())
}

async function shelve(s: Row, shelved: boolean) {
  busy.value = true
  try {
    await api(shelved ? 'PUT' : 'DELETE', `/api/admin/submissions/${s.id}/shelve`)
    emit('flash', { kind: 'success', text: t(shelved ? 'adminShelvedDone' : 'adminUnshelvedDone', { title: s.title }) })
    emit('reviewed')
    open.value = null
    await load()
  } catch (e) {
    emit('flash', { kind: 'danger', text: apiMessage(e, t) })
    await load()
  } finally {
    busy.value = false
  }
}

const DONE = { approve: 'adminSubApproved', reject: 'adminSubRejected', remove: 'adminSubRemoved' } as const

/** approve：上架；reject：拒绝待审投稿；remove：下架已发布的项目 */
async function review(s: Row, action: keyof typeof DONE) {
  busy.value = true
  try {
    const r = await api<{ submission: Detail }>('PUT', `/api/admin/submissions/${s.id}/${action}`, action === 'approve' ? {} : { json: { note: note.value.trim() } })
    const at = r.submission.publishAt
    emit('flash', {
      kind: 'success',
      text: action === 'approve' && at ? t('adminSubApprovedAt', { title: s.title, day: formatDay(at) }) : t(DONE[action], { title: s.title }),
    })
    emit('reviewed')
    if (action !== 'reject') void loadProjects()
    open.value = null
    rejecting.value = false
    await load()
  } catch (e) {
    emit('flash', { kind: 'danger', text: apiMessage(e, t) })
    await load() // 可能已被其他管理员处理
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <nav class="admin-tabs" :aria-label="t(lane === 'post' ? 'adminPosts' : 'adminProjects')">
    <a
      v-for="s in STATUSES"
      :key="s.id"
      :href="hrefFor({ status: s.id, page: 1 })"
      class="admin-tab"
      :class="{ 'is-active': s.id === status }"
      :aria-current="s.id === status ? 'page' : undefined"
    >{{ t(s.label) }}</a>
  </nav>

  <form class="admin-toolbar" role="search" @submit.prevent="search">
    <input v-model="input" type="search" class="input" :placeholder="t('adminSearchSubmissions')" :aria-label="t('adminSearchSubmissions')" maxlength="100" />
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
      <a v-if="q" :href="hrefFor({ q: '', page: 1 })">{{ t('adminClearFilter') }}</a>
    </p>
    <div class="box admin-list" :class="{ 'is-stale': loading }">
      <div v-if="!data.submissions.length" class="admin-empty muted">
        {{ status === 'pending' && !q ? t('adminSubEmpty') : t('adminEmpty') }}
      </div>
      <article v-for="s in data.submissions" :key="s.id" class="admin-sub" :class="{ 'is-open': open === s.id }">
        <div class="admin-row">
          <AppIcon :name="s.kind === 'post' ? 'file-text' : 'repo'" class="muted admin-sub-icon" />
          <div class="admin-user-main">
            <div class="admin-user-name">
              <button
                type="button"
                class="admin-sub-title"
                :aria-expanded="open === s.id"
                :aria-controls="`sub-detail-${s.id}`"
                @click="toggle(s)"
              >
                <strong>{{ s.title }}</strong>
                <AppIcon name="chevron-down" size="sm" class="admin-sub-caret" />
              </button>
              <span class="label">{{ t(KIND_LABEL[s.kind]) }}</span>
              <template v-if="s.status === 'approved' && s.publishAt">
                <span v-if="isScheduled(s)" class="label label-accent" :title="new Date(s.publishAt).toLocaleString()">{{ t('adminScheduledFor', { day: formatDay(s.publishAt) }) }}</span>
                <span v-else class="label label-success">{{ t('adminLive') }}</span>
              </template>
            </div>
            <div class="admin-meta muted">
              <a :href="userHref(s.author.handle)" class="admin-sub-author">
                <UserAvatar :handle="s.author.handle" :src="s.author.avatarUrl" :size="16" />{{ s.author.handle }}
              </a>
              <LevelBadge :xp="s.author.xp" />
              <a v-if="s.url" :href="s.url" target="_blank" rel="noopener noreferrer" class="mono truncate"><AppIcon name="brand-github" size="sm" />{{ s.owner }}/{{ s.name }}</a>
              <span>{{ s.category }}</span>
              <time :datetime="s.createdAt" :title="new Date(s.createdAt).toLocaleString()">{{ t('adminSubmittedAt', { time: formatRelative(s.createdAt) }) }}</time>
              <time v-if="s.reviewedAt" :datetime="s.reviewedAt" :title="new Date(s.reviewedAt).toLocaleString()">{{ t('adminReviewedAt', { time: formatRelative(s.reviewedAt) }) }}</time>
            </div>
            <p v-if="s.shelved && status === 'shelved'" class="admin-sub-hint muted">{{ t('adminShelvedHint') }}</p>
            <p v-if="(s.status === 'rejected' || s.status === 'removed') && s.reviewNote" class="sub-row-note">
              <strong>{{ t(s.status === 'removed' ? 'subRemoveNote' : 'subRejectNote') }}</strong>{{ s.reviewNote }}
            </p>
          </div>
        </div>

        <div v-if="open === s.id" :id="`sub-detail-${s.id}`" class="admin-sub-detail">
          <div v-if="detailError" class="flash flash-danger" role="alert"><AppIcon name="alert" size="sm" />{{ detailError }}</div>
          <div v-else-if="!detail" class="admin-list is-loading admin-sub-loading" aria-busy="true" />
          <template v-else>
            <dl class="admin-sub-fields">
              <template v-if="detail.description">
                <dt>{{ t('subDesc') }}</dt>
                <dd>{{ detail.description }}</dd>
              </template>
              <template v-if="detail.tags.length">
                <dt>{{ t('subTags') }}</dt>
                <dd><span v-for="tag in detail.tags" :key="tag" class="topic">{{ tag.toLowerCase() }}</span></dd>
              </template>
              <template v-if="detail.cover">
                <dt>{{ t('subCover') }}</dt>
                <dd><img :src="detail.cover" alt="" class="admin-sub-cover" referrerpolicy="no-referrer" loading="lazy" /></dd>
              </template>
              <template v-if="detail.reviewer">
                <dt>{{ t('adminReviewer') }}</dt>
                <dd>@{{ detail.reviewer }}</dd>
              </template>
            </dl>
            <div v-if="bodyHtml" class="admin-sub-body markdown-body" v-html="bodyHtml" />

            <div v-if="detail.status === 'pending' || detail.status === 'approved'" class="admin-sub-actions">
              <template v-if="rejecting">
                <label class="form-label" :for="`reject-note-${s.id}`">{{ t(detail.status === 'approved' ? 'adminRemoveNote' : 'adminRejectNote') }}<span class="optional">{{ t('subOptional') }}</span></label>
                <textarea
                  :id="`reject-note-${s.id}`"
                  v-model="note"
                  class="input textarea"
                  rows="3"
                  :maxlength="SUBMIT_LIMITS.reviewNote"
                  :placeholder="t(detail.status === 'approved' ? 'adminRemoveNotePh' : 'adminRejectNotePh')"
                />
                <div class="admin-sub-buttons">
                  <button type="button" class="btn" :disabled="busy" @click="rejecting = false">{{ t('cancel') }}</button>
                  <button type="button" class="btn admin-btn-danger" :disabled="busy" @click="review(s, detail.status === 'approved' ? 'remove' : 'reject')">
                    {{ t(detail.status === 'approved' ? 'adminConfirmRemove' : 'adminConfirmReject') }}
                  </button>
                </div>
              </template>
              <div v-else-if="detail.status === 'approved'" class="admin-sub-buttons">
                <a v-if="!isScheduled(detail)" :href="projectHref(s.id)" class="btn"><AppIcon name="external-link" size="sm" />{{ t('adminViewProject') }}</a>
                <button type="button" class="btn admin-btn-danger" :disabled="busy" @click="startReject(s.id)">{{ t('adminRemove') }}</button>
              </div>
              <div v-else class="admin-sub-buttons">
                <button type="button" class="btn admin-sub-shelve" :disabled="busy" @click="shelve(s, !detail.shelved)">
                  {{ detail.shelved ? t('adminUnshelve') : t('adminShelve') }}
                </button>
                <button type="button" class="btn admin-btn-danger" :disabled="busy" @click="startReject(s.id)">{{ t('adminReject') }}</button>
                <button type="button" class="btn btn-primary" :disabled="busy" @click="review(s, 'approve')">
                  <AppIcon name="check" size="sm" />{{ t('adminApprove') }}
                </button>
              </div>
            </div>
          </template>
        </div>
      </article>
    </div>
    <AdminPager :page="data.page" :total="data.total" :page-size="data.pageSize" :href="(p) => hrefFor({ page: p })" />
  </template>

  <div v-else class="box admin-list is-loading" aria-busy="true" />
</template>
