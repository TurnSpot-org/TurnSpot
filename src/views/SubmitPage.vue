<script setup lang="ts">
import { computed, nextTick, ref, watch, watchEffect } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import ImportForm from '../components/submit/ImportForm.vue'
import ArticleForm from '../components/submit/ArticleForm.vue'
import CardPreview from '../components/submit/CardPreview.vue'
import BottomSheet from '../components/BottomSheet.vue'
import BadgeEmbed from '../components/BadgeEmbed.vue'
import { HOME_HREF, MY_SUBMISSIONS_HREF, projectHref, loginHref, newHref, settingsHref, useRoute, type NewKind } from '../composables/useRoute'
import { useAccount } from '../composables/useAccount'
import { useSubmissions } from '../composables/useSubmissions'
import { useI18n } from '../i18n'
import { LEVELS, SUBMIT_MIN_LEVEL } from '../../shared/rules'
import { apiMessage } from '../utils/apiMessage'
import { readStorage, writeStorage } from '../utils/storage'
import type { Project, Submission, SubmissionKind } from '../types'
import '../styles/markdown.css'
import '../styles/submit.css'

/** project：投稿项目（GitHub 导入 / 手动编辑）；article：撰写独立文章 */
const props = defineProps<{ kind: NewKind }>()

const { t, formatRelative, formatDay } = useI18n()
const { submissions, remove } = useSubmissions()
const { me, ready, level, canSubmit } = useAccount()
const xpNeeded = computed(() => LEVELS[SUBMIT_MIN_LEVEL].xp - (me.value?.xp ?? 0))
const { replace, query } = useRoute()
const showMine = computed(() => props.kind === 'project' && query.value.get('section') === 'mine')

// 投稿需要登录
watchEffect(() => {
  if (ready.value && !me.value) replace(loginHref(showMine.value ? MY_SUBMISSIONS_HREF : newHref(props.kind)))
})

// 各页只列出对应类型的投稿
const mine = computed(() =>
  showMine.value ? submissions.value : submissions.value.filter((s) => (props.kind === 'article' ? s.kind === 'post' : s.kind !== 'post')),
)

const mode = ref<SubmissionKind>(readStorage<SubmissionKind>('ts:submit-mode', 'repo') === 'article' ? 'article' : 'repo')
watch(mode, (m) => writeStorage('ts:submit-mode', m))

// ---------- 提交结果 ----------
const done = ref<{ submission: Submission; preview: Project } | null>(null)
const mineEl = ref<HTMLElement | null>(null)
const doneEl = ref<HTMLElement | null>(null)

// 从头像菜单或直接打开链接时，等异步页面与登录状态就绪后再定位。
watch([showMine, mineEl], async ([shouldScroll, target]) => {
  if (!shouldScroll || !target) return
  await nextTick()
  requestAnimationFrame(() => {
    if (mineEl.value === target && showMine.value) target.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
}, { flush: 'post', immediate: true })

function onSubmitted(submission: Submission, preview: Project) {
  done.value = { submission, preview }
  window.scrollTo({ top: 0 })
  nextTick(() => doneEl.value?.focus())
}

function another() {
  done.value = null
  window.scrollTo({ top: 0 })
}

function viewMine() {
  mineEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// ---------- README 徽章（已过审的仓库项目）----------
const badgeTarget = ref<{ id: number; owner: string; name: string } | null>(null)
const badgeOpen = ref(false)
function openBadge(s: Submission) {
  if (!s.owner || !s.name) return
  badgeTarget.value = { id: s.id, owner: s.owner, name: s.name }
  badgeOpen.value = true
}

const removing = ref<number | null>(null)
async function withdraw(s: Submission) {
  if (!window.confirm(t(s.status === 'pending' ? 'subWithdrawConfirm' : 'subDeleteConfirm'))) return
  removing.value = s.id
  try {
    await remove(s.id)
  } catch (e) {
    window.alert(apiMessage(e, t))
  } finally {
    removing.value = null
  }
}

const STATUS = {
  pending: { label: 'subPending', cls: 'label-attention' },
  approved: { label: 'subApproved', cls: 'label-success' },
  rejected: { label: 'subRejected', cls: 'label-danger' },
  removed: { label: 'subRemoved', cls: 'label-danger' },
} as const

/** 已过审但还没到排期的公开时间 */
const isScheduled = (s: Submission) => s.status === 'approved' && !!s.publishAt && Date.parse(s.publishAt) > Date.now()
const isLive = (s: Submission) => s.status === 'approved' && !isScheduled(s)

const SOURCES: { id: SubmissionKind; icon: 'repo' | 'file-text'; label: 'subSourceRepo' | 'subSourceArticle' }[] = [
  { id: 'repo', icon: 'repo', label: 'subSourceRepo' },
  { id: 'article', icon: 'file-text', label: 'subSourceArticle' },
]
</script>

<template>
  <div v-if="me" class="submit-page">
    <h1 class="sr-only">{{ kind === 'article' ? t('newArticle') : t('newProject') }}</h1>

    <section v-if="!canSubmit" class="flash flash-info submit-locked">
      <AppIcon name="shield" />
      <div class="grow">
        <strong>{{ t('submitLocked', { n: SUBMIT_MIN_LEVEL }) }}</strong>
        <p>{{ t('submitLockedSub', { lv: level, xp: xpNeeded }) }}</p>
      </div>
      <a :href="settingsHref('level')" class="btn">{{ t('viewLevel') }}</a>
    </section>

    <!-- 提交完成 -->
    <section v-else-if="done" ref="doneEl" class="submit-done" tabindex="-1" aria-live="polite">
      <div class="flash flash-success">
        <AppIcon name="check-circle" />
        <div>
          <strong>{{ t('subDoneTitle', { title: done.submission.title }) }}</strong>
          <p>{{ t('subDoneBody') }}</p>
        </div>
      </div>
      <CardPreview :project="done.preview" bare />
      <div class="submit-done-actions">
        <a :href="HOME_HREF" class="btn">{{ t('subBackHome') }}</a>
        <button type="button" class="btn" @click="viewMine">{{ t('subViewMine') }}</button>
        <button type="button" class="btn btn-primary" @click="another">{{ t('subAnother') }}</button>
      </div>
    </section>

    <template v-else>
      <ArticleForm v-if="kind === 'article'" standalone @submitted="onSubmitted" />

      <template v-else>
      <fieldset class="source-picker" :class="{ 'is-repo': mode === 'repo' }">
        <legend class="sr-only">{{ t('subSource') }}</legend>
        <label v-for="s in SOURCES" :key="s.id" class="source-option" :class="{ 'is-checked': mode === s.id }">
          <input v-model="mode" type="radio" name="sub-source" :value="s.id" />
          <AppIcon :name="s.icon" class="source-icon" />
          <strong>{{ t(s.label) }}</strong>
        </label>
      </fieldset>

      <ImportForm v-if="mode === 'repo'" @submitted="onSubmitted" />
      <ArticleForm v-else @submitted="onSubmitted" />
      </template>
    </template>

    <!-- 我的投稿 -->
    <section v-if="mine.length || showMine" id="my-submissions" ref="mineEl" class="my-submissions" aria-labelledby="my-sub-title">
      <h2 id="my-sub-title" class="my-submissions-title">
        {{ t('subMine') }} <span class="count-pill mono">{{ mine.length }}</span>
      </h2>
      <TransitionGroup v-if="mine.length" tag="ul" name="list" class="box sub-list">
        <li v-for="s in mine" :key="s.id" class="sub-row">
          <AppIcon :name="s.kind === 'post' ? 'file-text' : 'repo'" class="muted sub-row-icon" />
          <div class="sub-row-main">
            <div class="sub-row-title">
              <a v-if="isLive(s)" :href="projectHref(s.id)" class="sub-row-link"><strong>{{ s.title }}</strong></a>
              <strong v-else>{{ s.title }}</strong>
              <span v-if="isScheduled(s)" class="label label-accent" :title="new Date(s.publishAt!).toLocaleString()">{{ t('subScheduled', { day: formatDay(s.publishAt!) }) }}</span>
              <span v-else class="label" :class="STATUS[s.status].cls">{{ t(STATUS[s.status].label) }}</span>
            </div>
            <div class="sub-row-meta">
              <a v-if="s.url" :href="s.url" target="_blank" rel="noopener noreferrer" class="mono">{{ s.owner }}/{{ s.name }}</a>
              <span>{{ s.category }}</span>
              <time :datetime="s.createdAt" :title="new Date(s.createdAt).toLocaleString()">{{ formatRelative(s.createdAt) }}</time>
            </div>
            <p v-if="s.status === 'rejected' || s.status === 'removed'" class="sub-row-note">
              <strong>{{ t(s.status === 'removed' ? 'subRemoveNote' : 'subRejectNote') }}</strong>{{ s.reviewNote || t('subRejectNoNote') }}
            </p>
          </div>
          <button
            v-if="isLive(s) && s.url && s.owner && s.name"
            type="button"
            class="btn btn-sm list-badge-btn"
            :title="t('badgePanelTitle')"
            @click="openBadge(s)"
          ><AppIcon name="award" size="sm" />{{ t('badgeBtn') }}</button>
          <button
            v-if="s.status === 'pending' || s.status === 'rejected'"
            type="button"
            class="btn btn-sm btn-danger-outline"
            :disabled="removing === s.id"
            @click="withdraw(s)"
          >{{ s.status === 'pending' ? t('subWithdraw') : t('delete') }}</button>
        </li>
      </TransitionGroup>
      <p v-else class="my-submissions-empty">{{ t('subMineEmpty') }}</p>
    </section>
    <BottomSheet v-model:open="badgeOpen" class="badge-dialog" :title="t('badgePanelTitle')">
      <div v-if="badgeTarget" class="badge-sheet-body">
        <p class="badge-sheet-desc">{{ t('badgePanelDesc') }}</p>
        <BadgeEmbed :id="badgeTarget.id" :owner="badgeTarget.owner" :name="badgeTarget.name" />
      </div>
    </BottomSheet>
  </div>
</template>
