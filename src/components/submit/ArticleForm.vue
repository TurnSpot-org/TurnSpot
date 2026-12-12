<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppIcon from '../AppIcon.vue'
import SelectMenu from './SelectMenu.vue'
import CoverPicker from './CoverPicker.vue'
import MarkdownEditor from './MarkdownEditor.vue'
import ProjectCover from '../ProjectCover.vue'
import { articleDraft, postDraft } from './drafts'
import { ARTICLE_TAG, DESC_MAX, MAX_TAGS, TAG_OPTIONS, TITLE_MAX, slugify, stripArticle, submitErrorText } from './shared'
import TagIcon from '../TagIcon.vue'
import { useAccount } from '../../composables/useAccount'
import { useSubmissions } from '../../composables/useSubmissions'
import { hasLocalImages } from '../../composables/useLocalImages'
import { useLeaveGuard } from '../../composables/useLeaveGuard'
import { useI18n } from '../../i18n'
import { parseRepoUrl, repoUrl } from '../../utils/github'
import type { Project, Submission, SubmissionInput } from '../../types'

/** standalone：独立文章，不关联仓库，分区固定为 Article、无标签 */
const props = defineProps<{ standalone?: boolean }>()
const emit = defineEmits<{ submitted: [submission: Submission, preview: Project] }>()

const { t, lang } = useI18n()
const { add } = useSubmissions()
const { state: f, savedAt, reset } = props.standalone ? postDraft : articleDraft
/** 文章作者为 TurnSpot ID（页面仅在登录后渲染） */
const me = useAccount().id.value
if (!props.standalone) stripArticle(f)

const editor = ref<InstanceType<typeof MarkdownEditor> | null>(null)
const editorError = ref('')

const tagOptions = computed(() => TAG_OPTIONS.filter((o) => o.id !== f.category))
watch(
  () => f.category,
  (c) => (f.tags = f.tags.filter((x) => x !== c)),
)
const tagsModel = computed({ get: () => f.tags, set: (v) => (f.tags = v as string[]) })

// ---------- 校验 ----------
const attempted = ref(false)
const urlTouched = ref(false)
const repoRef = computed(() => parseRepoUrl(f.url))
const urlError = computed(() => {
  if (props.standalone) return ''
  if (!f.url.trim()) return attempted.value ? t('subErrRequiredUrl') : ''
  if (!repoRef.value) return urlTouched.value || attempted.value ? t('subErrFormat') : ''
  return ''
})
const titleError = computed(() => (attempted.value && !f.title.trim() ? t('subErrTitle') : ''))
const bodyError = computed(() => (attempted.value && !f.body.trim() ? t('subErrBody') : ''))
const categoryError = computed(() => (attempted.value && !props.standalone && !f.category ? t('subErrCategory') : ''))
const errorCount = computed(() => [titleError.value, bodyError.value, urlError.value, categoryError.value].filter(Boolean).length)

function normalizeUrl() {
  urlTouched.value = true
  if (repoRef.value) f.url = repoUrl(repoRef.value)
}

// ---------- 预览 ----------
const slug = computed(() => slugify(f.title))
const preview = computed<Project>(() => ({
  id: 0,
  owner: me,
  name: slug.value,
  title: f.title.trim() || t('subPreviewTitle'),
  outline: f.description.trim(),
  category: props.standalone ? ARTICLE_TAG : f.category,
  tags: props.standalone ? [ARTICLE_TAG] : [...new Set([f.category, ...f.tags].filter(Boolean))],
  language: { name: 'Markdown', color: '#083fa1' },
  stars: 0,
  forks: 0,
  views: 0,
  gain: { week: 0, month: 0, year: 0 },
  kind: props.standalone ? 'post' : 'article',
  author: me,
  url: null,
  favorites: 0,
  publishedAt: new Date().toISOString(),
  cover: 'og',
  coverImage: f.cover || undefined,
}))

// ---------- 提交 ----------
const submitting = ref(false)
const submitError = ref('')

async function submit() {
  attempted.value = true
  urlTouched.value = true
  submitError.value = ''
  if (submitting.value) return
  const repository = repoRef.value
  if (errorCount.value || (!props.standalone && !repository)) {
    if (titleError.value) document.getElementById('art-title')?.focus()
    else if (bodyError.value) editor.value?.focus()
    else if (urlError.value) document.getElementById('art-url')?.focus()
    else document.getElementById('art-category')?.focus()
    return
  }
  const base = { title: f.title.trim(), description: f.description.trim(), cover: f.cover, body: f.body }
  const input: SubmissionInput =
    props.standalone || !repository
      ? { kind: 'post', ...base }
      : { kind: 'article', ...base, repo: repoUrl(repository), category: f.category, tags: [...f.tags] }
  const snapshot = { ...preview.value }
  submitting.value = true
  try {
    const sub = await add(input)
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
  editorError.value = ''
}

const dirty = computed(() => !!(f.url || f.title || f.body || f.description || f.cover))
useLeaveGuard(() => f.cover.startsWith('blob:') || hasLocalImages(f.body))
</script>

<template>
  <form class="article-form" novalidate @submit.prevent="submit">
    <div class="article-form-main">
      <div class="form-group" :class="{ 'has-error': titleError }">
        <label class="sr-only" for="art-title">{{ t('subTitle') }}</label>
        <input
          id="art-title"
          v-model="f.title"
          type="text"
          class="input input-title"
          :maxlength="TITLE_MAX"
          :placeholder="t('subArticleTitlePh')"
          required
          :aria-invalid="!!titleError || undefined"
        />
        <p v-if="titleError" class="field-error" role="alert"><AppIcon name="alert" size="sm" />{{ titleError }}</p>
      </div>

      <div class="form-group" :class="{ 'has-error': bodyError }">
        <MarkdownEditor
          ref="editor"
          v-model="f.body"
          :invalid="!!bodyError"
          describedby="art-body-error"
          @error="editorError = $event"
        >
          <template #status>
            <span v-if="savedAt && dirty" class="md-saved"><AppIcon name="check" size="sm" />{{ t('subDraftSaved') }}</span>
          </template>
        </MarkdownEditor>
        <p v-if="bodyError || editorError" id="art-body-error" class="field-error" role="alert">
          <AppIcon name="alert" size="sm" />{{ bodyError || editorError }}
        </p>
      </div>

      <div class="form-actions">
        <span class="form-actions-meta">
          <button v-if="dirty" type="button" class="link-btn" @click="clear()">{{ t('subDraftClear') }}</button>
        </span>
        <span class="form-actions-main">
          <span v-if="attempted && errorCount" class="text-danger">{{ t('subFixErrors', { n: errorCount }) }}</span>
          <span v-else-if="submitError" class="text-danger" role="alert">{{ submitError }}</span>
          <button type="submit" class="btn btn-primary" :disabled="submitting">
            <AppIcon v-if="submitting" name="loader" size="sm" class="spin" />{{ submitting ? t('subSubmitting') : t('subSubmit') }}
          </button>
        </span>
      </div>
    </div>

    <!-- 侧栏：与 GitHub issue 侧栏一致的元数据区 -->
    <aside class="article-form-side">
      <template v-if="!standalone">
      <div class="side-item" :class="{ 'has-error': urlError }">
        <label class="side-heading is-static" for="art-url"><span>{{ t('subRepoUrl') }}<span class="req" aria-hidden="true">*</span></span></label>
        <input
          id="art-url"
          v-model.trim="f.url"
          type="url"
          inputmode="url"
          class="input"
          placeholder="https://github.com/owner/repo"
          autocomplete="url"
          spellcheck="false"
          required
          :aria-invalid="!!urlError || undefined"
          :aria-describedby="urlError ? 'art-url-error' : undefined"
          @blur="normalizeUrl"
        />
        <p v-if="urlError" id="art-url-error" class="field-error" role="alert"><AppIcon name="alert" size="sm" />{{ urlError }}</p>
      </div>

      <div class="side-item" :class="{ 'has-error': categoryError }">
        <SelectMenu v-model="f.category" :options="TAG_OPTIONS" :title="t('subCategoryPick')" align="right">
          <template #trigger="{ toggle, open }">
            <button id="art-category" type="button" class="side-heading" aria-haspopup="listbox" :aria-expanded="open" @click="toggle">
              <span>{{ t('subCategory') }}<span class="req" aria-hidden="true">*</span></span>
              <AppIcon name="settings" size="sm" />
            </button>
          </template>
        </SelectMenu>
        <p v-if="f.category" class="side-value"><TagIcon :id="f.category" class="muted" />{{ f.category }}</p>
        <p v-else class="side-value muted">{{ t('subCategoryPick') }}</p>
        <p v-if="categoryError" class="field-error" role="alert"><AppIcon name="alert" size="sm" />{{ categoryError }}</p>
      </div>

      <div class="side-item">
        <SelectMenu v-model="tagsModel" :options="tagOptions" :title="t('subTagsAdd')" multiple :max="MAX_TAGS" align="right">
          <template #trigger="{ toggle, open }">
            <button type="button" class="side-heading" aria-haspopup="listbox" :aria-expanded="open" @click="toggle">
              <span>{{ t('subTags') }}</span>
              <AppIcon name="settings" size="sm" />
            </button>
          </template>
        </SelectMenu>
        <div v-if="f.tags.length" class="side-value topics">
          <span v-for="tag in f.tags" :key="tag" class="topic">{{ tag.toLowerCase() }}</span>
        </div>
        <p v-else class="side-value muted">{{ t('subTagsNone') }}</p>
      </div>
      </template>

      <div class="side-item">
        <label class="side-heading is-static" for="art-desc">{{ t('subDesc') }}</label>
        <textarea
          id="art-desc"
          v-model="f.description"
          class="input textarea textarea-sm"
          rows="3"
          :maxlength="DESC_MAX"
          :placeholder="t('subDescPh')"
        />
        <p class="note mono title-count">{{ f.description.length }}/{{ DESC_MAX }}</p>
      </div>

      <div class="side-item">
        <p class="side-heading is-static">{{ t('subCover') }}</p>
        <CoverPicker v-model="f.cover" compact>
          <template #default-cover>
            <ProjectCover kind="og" :owner="me" :name="slug" :title="f.title.trim() || t('subPreviewTitle')" />
          </template>
        </CoverPicker>
      </div>
    </aside>
  </form>
</template>
