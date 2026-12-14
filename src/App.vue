<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import IconSprite from './components/IconSprite.vue'
import AppIcon from './components/AppIcon.vue'
import AppHeader from './components/AppHeader.vue'
import SidebarFilter from './components/SidebarFilter.vue'
import DateRangeBar from './components/DateRangeBar.vue'
import MobileFilterBar from './components/MobileFilterBar.vue'
import BottomSheet from './components/BottomSheet.vue'
import { useMediaQuery } from './composables/useMediaQuery'
import ProjectCard from './components/ProjectCard.vue'
import SearchDialog from './components/SearchDialog.vue'
import CookieNotice from './components/CookieNotice.vue'
import { useProjects } from './composables/useProjects'
import { useAccount } from './composables/useAccount'
import { ALL_TAG } from './data/tags'
import { useI18n } from './i18n'
import { useTagPrefs } from './composables/useTagPrefs'
import { daysAgoStr, localDay } from './utils/date'
import { filterByQuery } from './utils/search'
import { HOME_HREF, legalHref, useRoute } from './composables/useRoute'
import { CONTACT_URL, REPO_URL } from './site'
import type { Project, RankKey } from './types'

// 页面懒加载
const ArticlePage = defineAsyncComponent(() => import('./views/ArticlePage.vue'))
const SubmitPage  = defineAsyncComponent(() => import('./views/SubmitPage.vue'))
const ProfilePage = defineAsyncComponent(() => import('./views/ProfilePage.vue'))
const SettingsPage = defineAsyncComponent(() => import('./views/SettingsPage.vue'))
const LoginPage   = defineAsyncComponent(() => import('./views/LoginPage.vue'))
const SignupPage  = defineAsyncComponent(() => import('./views/SignupPage.vue'))
const LegalPage   = defineAsyncComponent(() => import('./views/LegalPage.vue'))
const AdminPage   = defineAsyncComponent(() => import('./views/AdminPage.vue'))

const { t } = useI18n()
const { route, query: routeQuery, path: routePath, navigate, replace } = useRoute()
const { tags, move, toggle, reset: resetTags } = useTagPrefs()
const { projects, status: projectsStatus, reload: reloadProjects, findProject } = useProjects()

// ---------- 筛选状态（日期默认今天 → 今天） ----------
const label = ref(ALL_TAG)
const rank = ref<RankKey | null>(null)
const query = ref('')
const startDate = ref(daysAgoStr(0))
const endDate = ref(daysAgoStr(0))
const today = ref(daysAgoStr(0))
let midnightTimer: number | undefined

function refreshToday() {
  window.clearTimeout(midnightTimer)
  today.value = daysAgoStr(0)
  const now = new Date()
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  midnightTimer = window.setTimeout(refreshToday, nextMidnight.getTime() - now.getTime() + 1000)
}

onMounted(() => {
  refreshToday()
  window.addEventListener('focus', refreshToday)
})
onBeforeUnmount(() => {
  window.clearTimeout(midnightTimer)
  window.removeEventListener('focus', refreshToday)
})

// 被隐藏的标签若正处于选中状态，回退到 All Projects
watch(tags, (list) => {
  if (!list.some((tag) => tag.enabled && tag.id === label.value)) label.value = ALL_TAG
}, { deep: true })

// ---------- Star（本地持久化） ----------

// ---------- 路由：进入文章页置顶，返回首页恢复列表滚动位置 ----------
const isHome    = computed(() => route.value.name === 'home')
const newKind   = computed(() => (route.value.name === 'new' ? route.value.kind : null))
const isSubmit  = computed(() => newKind.value !== null)
const articleId = computed(() => (route.value.name === 'project' ? route.value.id : 0))
const profile   = computed(() => (route.value.name === 'user' ? route.value : null))
const settings  = computed(() => (route.value.name === 'settings' ? route.value.section : null))
const isLogin   = computed(() => route.value.name === 'login')
const signupStep = computed(() => (route.value.name === 'signup' ? route.value.step : null))
const legalDoc  = computed(() => (route.value.name === 'legal' ? route.value.doc : null))
const adminSection = computed(() => (route.value.name === 'admin' ? route.value.section : null))
const { authorOf, trackPresence } = useAccount()
trackPresence()

// ---------- 一次性提示（注册完成等）：显示后从地址栏移除参数 ----------
const NOTICES = { welcome: 'noticeWelcome', already_registered: 'noticeAlreadyRegistered' } as const
const notice = ref<(typeof NOTICES)[keyof typeof NOTICES] | null>(null)
watch(
  routeQuery,
  (q) => {
    const code = q.get('notice')
    if (!code || !isHome.value) return
    if (code in NOTICES) notice.value = NOTICES[code as keyof typeof NOTICES]
    replace(routePath.value)
  },
  { immediate: true },
)

// 页面切换时置顶；个人主页内切换标签不算换页
const pageKey = computed(() => {
  const r = route.value
  return r.name === 'project' ? `p:${r.id}` : r.name === 'new' ? `n:${r.kind}` : r.name === 'user' ? `u:${r.handle}` : r.name === 'settings' ? `s:${r.section}` : r.name === 'login' || r.name === 'signup' ? r.name : r.name === 'legal' ? `l:${r.doc}` : r.name === 'admin' ? 'admin' : 'home'
})
let homeScrollY = 0
let scrollTopOnHome = false
watch(pageKey, async (key, prev) => {
  if (prev === 'home') homeScrollY = window.scrollY
  await nextTick()
  window.scrollTo({ top: key === 'home' ? (scrollTopOnHome ? 0 : homeScrollY) : 0 })
  scrollTopOnHome = false
})

/** 从文章页带着筛选条件回到列表 */
function goHomeTop() {
  if (isHome.value) return window.scrollTo({ top: 0, behavior: 'smooth' })
  scrollTopOnHome = true
  navigate(HOME_HREF)
}

watch(
  [articleId, () => (articleId.value ? findProject(articleId.value)?.title : ''), newKind, () => profile.value?.handle, settings, isLogin, signupStep, legalDoc, adminSection, () => t('brandSub')],
  ([id, , kind, handle, section, login, signup, legal, adminSec]) => {
    const p = id ? findProject(id) : undefined
    const name = handle ? authorOf(handle).name : ''
    document.title = p
      ? `${p.title} · ${p.owner}/${p.name} · TurnSpot`
      : handle
        ? `${name === handle ? handle : `${handle} (${name})`} · TurnSpot`
      : section
        ? `${t('settings')} · TurnSpot`
      : login
        ? `${t('signInTitle')} · TurnSpot`
      : signup
        ? `${t('signupTitle')} · TurnSpot`
      : legal
        ? `${t(legal === 'privacy' ? 'privacyPolicy' : 'termsOfService')} · TurnSpot`
      : adminSec
        ? `${t('adminConsole')} · TurnSpot`
      : kind
        ? `${kind === 'article' ? t('newArticle') : t('newProject')} · TurnSpot`
        : `TurnSpot · ${t('brandSub')}`
  },
  { immediate: true },
)

// ---------- 派生数据 ----------
const inLabel = (p: Project, tag: string) => tag === ALL_TAG || p.category === tag || p.tags.includes(tag)

/** 日期 + 搜索过滤后的集合（用于侧栏计数） */
const baseFiltered = computed(() => {
  const inRange = projects.value.filter((p) => {
    const d = localDay(p.publishedAt)
    return (!startDate.value || d >= startDate.value) && (!endDate.value || d <= endDate.value)
  })
  return filterByQuery(inRange, query.value)
})

const labelCounts = computed(() =>
  Object.fromEntries(tags.value.map((tag) => [tag.id, baseFiltered.value.filter((p) => inLabel(p, tag.id)).length])),
)

const sorters: Record<RankKey, (a: Project, b: Project) => number> = {
  week: (a, b) => b.gain.week - a.gain.week,
  month: (a, b) => b.gain.month - a.gain.month,
  year: (a, b) => b.gain.year - a.gain.year,
  total: (a, b) => b.stars - a.stars,
}

const visible = computed(() => {
  const filtered = baseFiltered.value.filter((p) => inLabel(p, label.value))
  return rank.value ? [...filtered].sort(sorters[rank.value]) : filtered.sort(sorters.total)
})

/**
 * 默认视图（今天、无搜索 / 分类 / 排行）当天没有新公开的项目时，改为展示近 7 天 Star 增长最多的项目，
 * 避免首页空白。只取 GitHub 项目（文章没有 Star），增长相同再比总 Star；只影响展示，不改发布数据。
 */
const FALLBACK_COUNT = 6
const isDefaultView = computed(
  () => startDate.value === today.value && endDate.value === today.value && !query.value && label.value === ALL_TAG && !rank.value,
)
const fallback = computed(() =>
  isDefaultView.value && !visible.value.length
    ? projects.value
        .filter((p) => p.kind !== 'post')
        .sort((a, b) => b.gain.week - a.gain.week || b.stars - a.stars)
        .slice(0, FALLBACK_COUNT)
    : [],
)

// ---------- 交互 ----------
function showRecent() {
  startDate.value = daysAgoStr(30)
  endDate.value = today.value
}

function pickTag(tag: string) {
  if (tags.value.some((x) => x.enabled && x.id === tag)) label.value = tag
  else query.value = `tag:${tag}`
  goHomeTop()
}

function applySearch(q: string) {
  query.value = q
  if (!isHome.value) goHomeTop()
}

function applyInterval(start: string, end: string) {
  startDate.value = start > today.value ? today.value : start
  endDate.value = end > today.value ? today.value : end
}

function resetFilters() {
  label.value = ALL_TAG
  rank.value = null
  query.value = ''
  startDate.value = daysAgoStr(30)
  endDate.value = daysAgoStr(0)
}

// ---------- 小屏筛选：分区横排，日期 / 排行 / 自定义标签收进底部面板 ----------
const isNarrow = useMediaQuery('(max-width: 767px)')
const sheetOpen = ref(false)
const filterSummary = computed(() => {
  const s = startDate.value
  const e = endDate.value
  let range = `${s.slice(5)} – ${e.slice(5)}`
  if (e === today.value) {
    if (s === today.value) range = t('rangeToday')
    else if (s === daysAgoStr(7)) range = t('rangeLast7')
    else if (s === daysAgoStr(30)) range = t('rangeLast30')
  } else if (s === e) range = s.slice(5)
  return rank.value ? `${t(`rank_${rank.value}`)} · ${range}` : range
})
function resetSheet() {
  label.value = ALL_TAG
  rank.value = null
  startDate.value = today.value
  endDate.value = today.value
}
watch(isNarrow, (narrow) => {
  if (!narrow) sheetOpen.value = false
})

const searchDialog = ref<InstanceType<typeof SearchDialog> | null>(null)
const openSearch = () => searchDialog.value?.open(query.value)

// `/` 或 ⌘K / Ctrl+K 打开搜索
function onGlobalKey(e: KeyboardEvent) {
  const el = document.activeElement as HTMLElement | null
  const typing = !!el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)
  if ((e.key === '/' && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
    e.preventDefault()
    openSearch()
  }
}
onMounted(() => document.addEventListener('keydown', onGlobalKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onGlobalKey))

const year = new Date().getFullYear()
</script>

<template>
  <IconSprite />
  <AppHeader :query="query" @open-search="openSearch" />

  <main v-if="isSubmit" class="article-main-wrap">
    <SubmitPage :key="newKind!" :kind="newKind!" />
  </main>

  <main v-else-if="settings">
    <SettingsPage :section="settings" />
  </main>

  <main v-else-if="isLogin">
    <LoginPage />
  </main>

  <main v-else-if="adminSection">
    <AdminPage :section="adminSection" />
  </main>

  <main v-else-if="legalDoc">
    <LegalPage :doc="legalDoc" />
  </main>

  <main v-else-if="signupStep">
    <SignupPage :key="signupStep" :step="signupStep" />
  </main>

  <main v-else-if="profile">
    <ProfilePage :key="profile.handle" :handle="profile.handle" :tab="profile.tab" @pick-tag="pickTag" />
  </main>

  <main v-else-if="!isHome" class="article-main-wrap">
    <ArticlePage :key="articleId" :id="articleId" @pick-tag="pickTag" @search="applySearch" />
  </main>

  <main v-else class="layout">
    <SidebarFilter
      v-if="!isNarrow"
      v-model:label="label"
      v-model:rank="rank"
      :tags="tags"
      :counts="labelCounts"
      :start-date="startDate"
      :end-date="endDate"
      :today="today"
      @move="move"
      @toggle="toggle"
      @reset-tags="resetTags"
      @select-interval="applyInterval"
    />

    <div class="content">
      <div v-if="notice" class="flash flash-success home-flash" role="status">
        <AppIcon name="check-circle" size="sm" />
        <span class="grow">{{ t(notice) }}</span>
        <button type="button" class="flash-close" :aria-label="t('close')" @click="notice = null"><AppIcon name="x" size="sm" /></button>
      </div>
      <DateRangeBar v-if="!isNarrow" v-model:start="startDate" v-model:end="endDate" :today="today" :rank-active="rank !== null" />
      <template v-else>
        <MobileFilterBar
          v-model:label="label"
          :tags="tags"
          :counts="labelCounts"
          :summary="filterSummary"
          :active="rank !== null || startDate !== today || endDate !== today"
          @open="sheetOpen = true"
        />
        <BottomSheet v-model:open="sheetOpen" :title="t('filters')">
          <template #start><button type="button" class="link-btn" @click="resetSheet">{{ t('reset') }}</button></template>
          <DateRangeBar v-model:start="startDate" v-model:end="endDate" :today="today" :rank-active="rank !== null" />
          <SidebarFilter
            v-model:label="label"
            v-model:rank="rank"
            :tags="tags"
            :counts="labelCounts"
            :start-date="startDate"
            :end-date="endDate"
            :today="today"
            @move="move"
            @toggle="toggle"
            @reset-tags="resetTags"
            @select-interval="applyInterval"
          />
        </BottomSheet>
      </template>

      <div class="result-summary">
        <span>
          <strong>{{ t('results', { n: visible.length }) }}</strong>
          <template v-if="rank"> · {{ t('sortedBy', { rank: t(`rank_${rank}`) }) }}</template>
        </span>
        <span v-if="query" class="filter-pill">
          {{ query }}
          <button type="button" aria-label="Clear search" @click="query = ''">×</button>
        </span>
        <span v-if="label !== ALL_TAG" class="filter-pill">
          {{ label }}
          <button type="button" aria-label="Clear label" @click="label = ALL_TAG">×</button>
        </span>
      </div>

      <TransitionGroup tag="section" name="card" class="card-list">
        <ProjectCard
          v-for="(p, i) in visible"
          :key="p.id"
          :project="p"
          :index="i"
          :rank="rank ?? 'total'"
          :style="{ animationDelay: `${Math.min(i * 45, 225)}ms` }"
          @pick-tag="pickTag"
        />
      </TransitionGroup>

      <div v-if="projectsStatus === 'error' && !projects.length" class="flash flash-danger home-flash" role="alert">
        <AppIcon name="alert" size="sm" />
        <span class="grow">{{ t('projectsLoadError') }}</span>
        <button type="button" class="btn btn-sm" @click="reloadProjects">{{ t('retry') }}</button>
      </div>
      <div v-else-if="projectsStatus === 'loading' && !projects.length" class="card-list is-loading" aria-busy="true" :aria-label="t('loadingProjects')" />
      <template v-else-if="fallback.length">
        <div class="flash flash-info home-flash" role="status">
          <AppIcon name="info" size="sm" />
          <span class="grow">{{ t('fallbackNote') }}</span>
          <button type="button" class="btn btn-sm" @click="showRecent">{{ t('fallbackRecent') }}</button>
        </div>
        <section class="card-list">
          <ProjectCard v-for="(p, i) in fallback" :key="p.id" :project="p" :index="i" rank="week" @pick-tag="pickTag" />
        </section>
      </template>
      <div v-else-if="!visible.length" class="empty-state">
        <div class="empty-icon"><AppIcon name="inbox" /></div>
        <p class="empty-title">{{ t('emptyTitle') }}</p>
        <p class="empty-sub mono">{{ t('emptySub') }}</p>
        <button type="button" class="btn" @click="resetFilters">{{ t('resetFilters') }}</button>
      </div>
    </div>
  </main>

  <footer class="site-footer" :class="{ 'is-wide': !isHome }">
    <span class="footer-meta">
      <span>© {{ year }} TurnSpot · {{ t('brandSub') }}</span>
      <span class="mono">Fair Discovery Protocol</span>
    </span>
    <nav :aria-label="t('footerNav')">
      <ul class="footer-links">
        <li><a :href="legalHref('privacy')">{{ t('privacyPolicy') }}</a></li>
        <li><a :href="legalHref('terms')">{{ t('termsOfService') }}</a></li>
        <li><a :href="CONTACT_URL" target="_blank" rel="noopener noreferrer">{{ t('contact') }}</a></li>
        <li><a :href="REPO_URL" target="_blank" rel="noopener noreferrer"><AppIcon name="brand-github" size="sm" />GitHub</a></li>
      </ul>
    </nav>
  </footer>

  <SearchDialog ref="searchDialog" :projects="projects" @apply="applySearch" />
  <CookieNotice />
</template>
