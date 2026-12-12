<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import AppIcon from '../AppIcon.vue'
import SelectMenu from './SelectMenu.vue'
import CoverPicker from './CoverPicker.vue'
import { importDraft } from './drafts'
import { DESC_MAX, MAX_TAGS, TAG_OPTIONS, TITLE_MAX, orgPeopleUrl, stripArticle, submitErrorText, suggestTags } from './shared'
import TagIcon from '../TagIcon.vue'
import { useAccount } from '../../composables/useAccount'
import { useSubmissions } from '../../composables/useSubmissions'
import { useLeaveGuard } from '../../composables/useLeaveGuard'
import { useI18n } from '../../i18n'
import {
  fetchRepo, isRepoError, languageColor, openGraphImage, parseRepoUrl, repoUrl,
  type RepoError, type RepoInfo, type RepoRef,
} from '../../utils/github'
import type { Project, Submission } from '../../types'

const emit = defineEmits<{ submitted: [submission: Submission, preview: Project] }>()

const { t, formatCompact, lang } = useI18n()
const { add, hasPendingRepo } = useSubmissions()
const { state: f, savedAt, reset } = importDraft
/** 绑定的 GitHub 用户名，用于校验仓库所有者（页面仅在登录后渲染） */
const me = useAccount().me.value?.githubLogin ?? ''
stripArticle(f)

// ---------- 仓库读取 ----------
const repoRef = computed(() => parseRepoUrl(f.url))
const repo = ref<RepoInfo | null>(null)
const fetchError = ref<RepoError | null>(null)
const loading = ref(false)
const autoTagged = ref(false)
let ctrl: AbortController | null = null
let timer = 0

const refKey = (r: RepoRef | null) => (r ? `${r.owner}/${r.repo}`.toLowerCase() : '')

async function load(r: RepoRef) {
  ctrl?.abort()
  const c = (ctrl = new AbortController())
  loading.value = true
  fetchError.value = null
  try {
    const res = await fetchRepo(r, c.signal)
    if (isRepoError(res)) fetchError.value = res
    else {
      repo.value = res
      applySuggestions(res)
    }
  } catch {
    return // 已被新的请求取代
  } finally {
    if (ctrl === c) loading.value = false
  }
}

watch(
  () => refKey(repoRef.value),
  () => {
    clearTimeout(timer)
    ctrl?.abort()
    repo.value = null
    fetchError.value = null
    loading.value = false
    const r = repoRef.value
    if (r) {
      loading.value = true
      timer = window.setTimeout(() => load(r), 350)
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  clearTimeout(timer)
  ctrl?.abort()
})

/** 未手动改过标签时，根据 topics / 语言预选 */
function applySuggestions(r: RepoInfo) {
  if (f.tagsTouched) return
  const sug = suggestTags(r)
  if (!sug.length) return
  if (!f.category) f.category = sug[0]
  f.tags = sug.filter((x) => x !== f.category).slice(0, MAX_TAGS)
  autoTagged.value = true
}

function normalizeUrl() {
  urlTouched.value = true
  if (repoRef.value) f.url = repoUrl(repoRef.value)
}

// ---------- 分区 / 标签 ----------
const tagOptions = computed(() => TAG_OPTIONS.filter((o) => o.id !== f.category))
watch(
  () => f.category,
  (c) => (f.tags = f.tags.filter((x) => x !== c)),
)
const tagsModel = computed({
  get: () => f.tags,
  set: (v) => {
    f.tags = v as string[]
    f.tagsTouched = true
    autoTagged.value = false
  },
})
function removeTag(tag: string) {
  tagsModel.value = f.tags.filter((x) => x !== tag)
}

// ---------- 校验 ----------
const urlTouched = ref(false)
const attempted = ref(false)

const ownerOk = computed(() => !repo.value || repo.value.ownerType === 'Organization' || repo.value.owner.toLowerCase() === me.toLowerCase())

const urlError = computed<{ msg: string; retry?: boolean } | null>(() => {
  if (!f.url.trim()) return attempted.value ? { msg: t('subErrRequiredUrl') } : null
  if (!repoRef.value) return urlTouched.value || attempted.value ? { msg: t('subErrFormat') } : null
  const e = fetchError.value
  if (e?.code === 'not-found') return { msg: t('subErrNotFound') }
  if (e?.code === 'network') return { msg: t('subErrNetwork'), retry: true }
  if (e?.code === 'rate-limit') {
    const time = e.resetAt?.toLocaleTimeString(lang.value, { hour: '2-digit', minute: '2-digit' })
    return { msg: time ? t('subErrRateLimit', { time }) : t('subErrRateLimitSoon'), retry: true }
  }
  const r = repo.value
  if (!r) return null
  if (!ownerOk.value) return { msg: t('subErrOwner', { owner: r.owner, me }) }
  // 已上架仓库的冷却期由服务端判断，提交时提示可再投日期
  if (hasPendingRepo(r.owner, r.name)) return { msg: t('subErrSubmitted') }
  return null
})
const titleError = computed(() => (attempted.value && !f.title.trim() ? t('subErrTitle') : ''))
const categoryError = computed(() => (attempted.value && !f.category ? t('subErrCategory') : ''))
const errorCount = computed(() => [urlError.value, titleError.value, categoryError.value].filter(Boolean).length)

// ---------- 预览 ----------
const preview = computed<Project>(() => {
  const r = repo.value
  return {
    id: 0,
    owner: r?.owner ?? repoRef.value?.owner ?? me,
    name: r?.name ?? repoRef.value?.repo ?? 'repository',
    title: f.title.trim() || t('subPreviewTitle'),
    outline: f.description.trim() || r?.description || '',
    category: f.category,
    tags: [...new Set([f.category, ...f.tags].filter(Boolean))],
    language: { name: r?.language ?? '', color: languageColor(r?.language ?? null) },
    stars: r?.stars ?? 0,
    forks: r?.forks ?? 0,
    views: 0,
    gain: { week: 0, month: 0, year: 0 },
    kind: 'repo',
    author: useAccount().id.value,
    url: r?.url ?? null,
    favorites: 0,
    publishedAt: new Date().toISOString(),
    cover: 'og',
    coverImage: f.cover || (r && repoRef.value ? openGraphImage(repoRef.value) : undefined),
  }
})

// ---------- 提交 ----------
function focusFirstError() {
  const id = urlError.value ? 'sub-url' : titleError.value ? 'sub-title' : 'sub-category'
  const el = document.getElementById(id)
  el?.focus()
  el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
}

const submitting = ref(false)
const submitError = ref('')

async function submit() {
  attempted.value = true
  urlTouched.value = true
  submitError.value = ''
  if (loading.value || submitting.value) return
  if (errorCount.value || !repo.value) return focusFirstError()
  const r = repo.value
  const snapshot = { ...preview.value }
  submitting.value = true
  try {
    const sub = await add({
      kind: 'repo',
      title: f.title.trim(),
      description: f.description.trim(),
      cover: f.cover,
      repo: r.url,
      category: f.category,
      tags: [...f.tags],
    })
    clear(false)
    emit('submitted', sub, snapshot)
  } catch (e) {
    submitError.value = submitErrorText(e, t, lang.value)
  } finally {
    submitting.value = false
  }
}

function clear(ask = true) {
  if (ask && !window.confirm(t('subDraftClearConfirm'))) return
  reset()
  attempted.value = false
  urlTouched.value = false
  autoTagged.value = false
}

const dirty = computed(() => !!(f.url || f.title || f.description || f.cover))
useLeaveGuard(() => f.cover.startsWith('blob:'))
</script>

<template>
  <div class="submit-grid">
    <form class="submit-form" novalidate @submit.prevent="submit">
      <!-- 仓库地址 -->
      <div class="form-group" :class="{ 'has-error': urlError }">
        <label class="form-label" for="sub-url">{{ t('subRepoUrl') }}<span class="req" aria-hidden="true">*</span></label>
        <div class="input-group">
          <AppIcon name="repo" class="input-icon" />
          <input
            id="sub-url"
            v-model.trim="f.url"
            type="url"
            inputmode="url"
            class="input"
            placeholder="https://github.com/owner/repo"
            autocomplete="off"
            spellcheck="false"
            required
            :aria-invalid="!!urlError || undefined"
            aria-describedby="sub-url-note sub-url-error"
            @blur="normalizeUrl"
          />
          <AppIcon v-if="loading" name="loader" class="input-icon-end spin" />
        </div>
        <p id="sub-url-note" class="note">{{ t('subRepoUrlNote', { me }) }}</p>
        <p v-if="urlError" id="sub-url-error" class="field-error" role="alert">
          <AppIcon name="alert" size="sm" />
          <span>{{ urlError.msg }}</span>
          <button v-if="urlError.retry && repoRef" type="button" class="link-btn" @click="load(repoRef)">{{ t('subRetry') }}</button>
        </p>
        <p v-else-if="loading" class="note" aria-live="polite">{{ t('subRepoLoading') }}</p>

        <div v-if="repo && ownerOk" class="repo-summary">
          <img class="repo-avatar" :src="repo.ownerAvatar" alt="" width="20" height="20" referrerpolicy="no-referrer" />
          <div class="repo-summary-main">
            <div class="repo-summary-title">
              <a :href="repo.url" target="_blank" rel="noopener noreferrer">{{ repo.fullName }}</a>
              <span v-if="repo.archived" class="label label-attention">{{ t('subArchived') }}</span>
              <span v-if="repo.fork" class="label">Fork</span>
            </div>
            <p v-if="repo.description" class="repo-summary-desc">{{ repo.description }}</p>
            <div class="repo-summary-meta">
              <span v-if="repo.language" class="meta-item"><span class="lang-dot" :style="{ background: languageColor(repo.language) }" />{{ repo.language }}</span>
              <span class="meta-item"><AppIcon name="star" size="sm" />{{ formatCompact(repo.stars) }}</span>
              <span class="meta-item"><AppIcon name="git-fork" size="sm" />{{ formatCompact(repo.forks) }}</span>
            </div>
          </div>
        </div>
        <p v-if="repo && repo.ownerType === 'Organization'" class="note note-info">
          <AppIcon name="info" size="sm" />
          <span>
            {{ t('subOrgNote', { org: repo.owner }) }}
            <a :href="orgPeopleUrl(repo.owner, me)" target="_blank" rel="noopener noreferrer">{{ t('subOrgNoteLink') }}</a>
          </span>
        </p>
        <p class="note note-info">
          <AppIcon name="info" size="sm" /><span>{{ t('subReadmeHtmlNote') }}</span>
        </p>
      </div>

      <!-- 标题 -->
      <div class="form-group" :class="{ 'has-error': titleError }">
        <label class="form-label" for="sub-title">{{ t('subTitle') }}<span class="req" aria-hidden="true">*</span></label>
        <input
          id="sub-title"
          v-model="f.title"
          type="text"
          class="input"
          :maxlength="TITLE_MAX"
          :placeholder="t('subTitlePh')"
          required
          :aria-invalid="!!titleError || undefined"
          aria-describedby="sub-title-note"
        />
        <p id="sub-title-note" class="note mono title-count" :class="{ 'text-attention': f.title.length > TITLE_MAX - 10 }">
          {{ f.title.length }}/{{ TITLE_MAX }}
        </p>
        <p v-if="titleError" class="field-error" role="alert"><AppIcon name="alert" size="sm" />{{ titleError }}</p>
      </div>

      <!-- 简介 -->
      <div class="form-group">
        <label class="form-label" for="sub-desc">{{ t('subDesc') }}<span class="optional">{{ t('subOptional') }}</span></label>
        <textarea
          id="sub-desc"
          v-model="f.description"
          class="input textarea"
          rows="3"
          :maxlength="DESC_MAX"
          :placeholder="repo ? (repo.description ? t('subDescPhRepo', { desc: repo.description }) : t('subDescPhNone')) : ''"
          aria-describedby="sub-desc-note"
        />
        <p id="sub-desc-note" class="note note-split">
          <span>{{ t('subDescNoteRepo') }}</span>
          <span class="mono">{{ f.description.length }}/{{ DESC_MAX }}</span>
        </p>
      </div>

      <!-- 封面 -->
      <div class="form-group">
        <span class="form-label">{{ t('subCover') }}<span class="optional">{{ t('subOptional') }}</span></span>
        <CoverPicker v-model="f.cover" :default-src="repo && repoRef ? openGraphImage(repoRef) : undefined">
          <template #default-cover><span class="cover-empty"><AppIcon name="image" /></span></template>
        </CoverPicker>
        <p class="note">{{ t('subCoverNoteRepo') }}</p>
      </div>

      <!-- 分区 + 标签 -->
      <div class="form-row">
        <div class="form-group" :class="{ 'has-error': categoryError }">
          <span class="form-label" id="sub-category-label">{{ t('subCategory') }}<span class="req" aria-hidden="true">*</span></span>
          <SelectMenu v-model="f.category" :options="TAG_OPTIONS" :title="t('subCategoryPick')">
            <template #trigger="{ toggle, open, panelId }">
              <button
                id="sub-category"
                type="button"
                class="btn select-btn"
                aria-haspopup="listbox"
                :aria-expanded="open"
                :aria-controls="open ? panelId : undefined"
                aria-labelledby="sub-category-label sub-category"
                @click="toggle"
              >
                <template v-if="f.category"><TagIcon :id="f.category" class="muted" />{{ f.category }}</template>
                <span v-else class="muted">{{ t('subCategoryPick') }}</span>
                <AppIcon name="chevron-down" size="sm" class="muted select-caret" />
              </button>
            </template>
          </SelectMenu>
          <p v-if="categoryError" class="field-error" role="alert"><AppIcon name="alert" size="sm" />{{ categoryError }}</p>
        </div>

        <div class="form-group">
          <span class="form-label">{{ t('subTags') }}<span class="optional">{{ t('subOptional') }} · {{ t('subTagsNote', { n: MAX_TAGS }) }}</span></span>
          <div class="tag-field">
            <span v-for="tag in f.tags" :key="tag" class="topic tag-token">
              {{ tag.toLowerCase() }}
              <button type="button" :aria-label="`${t('subRemove')} ${tag}`" @click="removeTag(tag)"><AppIcon name="x" size="sm" /></button>
            </span>
            <SelectMenu v-model="tagsModel" :options="tagOptions" :title="t('subTagsAdd')" multiple :max="MAX_TAGS">
              <template #trigger="{ toggle, open }">
                <button type="button" class="btn btn-sm" aria-haspopup="listbox" :aria-expanded="open" @click="toggle">
                  <AppIcon name="plus" size="sm" />{{ t('subTagsAdd') }}
                </button>
              </template>
            </SelectMenu>
          </div>
          <p v-if="autoTagged" class="note">{{ t('subTagsAuto') }}</p>
        </div>
      </div>

      <div class="form-actions">
        <span class="form-actions-meta">
          <span v-if="savedAt && dirty"><AppIcon name="check" size="sm" />{{ t('subDraftSaved') }}</span>
          <button v-if="dirty" type="button" class="link-btn" @click="clear()">{{ t('subDraftClear') }}</button>
        </span>
        <span class="form-actions-main">
          <span v-if="attempted && errorCount" class="text-danger">{{ t('subFixErrors', { n: errorCount }) }}</span>
          <span v-else-if="submitError" class="text-danger" role="alert">{{ submitError }}</span>
          <button type="submit" class="btn btn-primary" :disabled="loading || submitting">
            <AppIcon v-if="submitting" name="loader" size="sm" class="spin" />{{ submitting ? t('subSubmitting') : t('subSubmit') }}
          </button>
        </span>
      </div>
    </form>
  </div>
</template>
