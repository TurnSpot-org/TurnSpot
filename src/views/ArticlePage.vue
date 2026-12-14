<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import UserAvatar from '../components/UserAvatar.vue'
import ArticleToc from '../components/ArticleToc.vue'
import AuthorCard from '../components/AuthorCard.vue'
import RelatedProjects from '../components/RelatedProjects.vue'
import BottomSheet from '../components/BottomSheet.vue'
import BadgeEmbed from '../components/BadgeEmbed.vue'
import { useMediaQuery } from '../composables/useMediaQuery'
import { loadUser } from '../composables/useUsers'
import { fetchProject, isArticle, recordView, useProjects } from '../composables/useProjects'
import { HOME_HREF, useRoute } from '../composables/useRoute'
import { useFavorites } from '../composables/useFavorites'
import { useAccount } from '../composables/useAccount'
import { READ_MS } from '../../shared/rules'
import { useI18n } from '../i18n'
import { localDay } from '../utils/date'
import { apiMessage } from '../utils/apiMessage'
import type { Project, ProjectDetail } from '../types'
import { renderMarkdown, type TocItem } from '../utils/markdown'
import '../styles/markdown.css'
import '../styles/article.css'

// 评论区滚动到附近时才加载
const CommentSection = defineAsyncComponent(() => import('../components/CommentSection.vue'))

const props = defineProps<{ id: number }>()
const emit = defineEmits<{ pickTag: [tag: string]; search: [query: string] }>()

const { t, formatCompact } = useI18n()
const { isFavorited, isBusy, toggleFavorite, favoritesOf } = useFavorites()

const { projects, findProject } = useProjects()
const detail = ref<ProjectDetail | null>(null)
/** notfound：不存在、未发布或已下架 */
const loadState = ref<'loading' | 'ready' | 'notfound' | 'error'>('loading')
// 列表已加载时先用列表数据渲染头部，正文到达后替换
const project = computed<Project | undefined>(() => detail.value ?? (loadState.value === 'notfound' ? undefined : findProject(props.id)))

// 停留超过 10 秒记为阅读
const { earn, authorOf, id, ready: accountReady } = useAccount()
watch(
  () => project.value?.id,
  (id, _, onCleanup) => {
    if (id === undefined) return
    const timer = setTimeout(() => earn('read', id), READ_MS)
    onCleanup(() => clearTimeout(timer))
  },
  { immediate: true },
)
// 作者资料（含头像、关注数）向服务端查询并缓存；authorOf 会随缓存更新
watch(
  () => project.value?.author,
  (handle) => void (handle && loadUser(handle)),
  { immediate: true },
)

const author = computed(() => (project.value ? authorOf(project.value.author) : null))
const authorProjectCount = computed(() => projects.value.filter((p) => p.author === project.value?.author).length)

/** 相关推荐：同分类 + 共同标签加权 */
const related = computed(() => {
  const cur = project.value
  if (!cur) return []
  return projects.value.filter((p) => p.id !== cur.id)
    .map((p) => ({
      p,
      score: (p.category === cur.category ? 3 : 0) + p.tags.filter((tag) => cur.tags.includes(tag)).length * 2 + (p.author === cur.author ? 1 : 0),
    }))
    .sort((a, b) => b.score - a.score || b.p.stars - a.p.stars)
    .map((x) => x.p)
})

// ---------- 正文 ----------
const status = ref<'loading' | 'ready' | 'missing'>('loading')
const html = ref('')
const toc = ref<TocItem[]>([])
const readMinutes = ref(0)
const bodyEl = ref<HTMLElement | null>(null)

const outlineParts = computed(() =>
  (project.value?.outline ?? '').split('`').map((text, i) => ({ text, code: i % 2 === 1 })),
)

// ---------- 站内收藏 ----------
const favorited = computed(() => !!project.value && isFavorited(project.value.id))
const favoriteCount = computed(() => (project.value ? favoritesOf(project.value) : 0))
const popping = ref(false)
const favoriteError = ref('')
async function onFavorite() {
  if (!project.value) return
  favoriteError.value = ''
  popping.value = false
  requestAnimationFrame(() => (popping.value = true))
  try {
    await toggleFavorite(project.value)
  } catch (e) {
    favoriteError.value = apiMessage(e, t)
  }
}

// ---------- 小屏：底部操作栏（顶部按钮滚出屏幕后出现）、目录面板 ----------
const isNarrow = useMediaQuery('(max-width: 767px)')
const actionsEl = ref<HTMLElement | null>(null)
const actionsOnScreen = ref(true)
let actionsIo: IntersectionObserver | null = null
watch(actionsEl, (el) => {
  actionsIo?.disconnect()
  if (!el) return
  actionsIo = new IntersectionObserver(([entry]) => (actionsOnScreen.value = entry.isIntersecting), { rootMargin: '-64px 0px 0px 0px' })
  actionsIo.observe(el)
})
const showBar = computed(() => isNarrow.value && !actionsOnScreen.value)
const tocSheet = ref(false)
function jumpFromSheet(id: string) {
  tocSheet.value = false
  // 等面板收起后再滚动
  window.setTimeout(() => jumpTo(id), 220)
}
function goComments() {
  commentsAnchor.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// ---------- 目录高亮 + 阅读进度 ----------
const activeId = ref('')
const progress = ref(0)
const HEADER_OFFSET = 96
let raf = 0

function measure() {
  raf = 0
  const headings = toc.value.map((item) => document.getElementById(item.id)).filter((el): el is HTMLElement => !!el)
  let current = headings[0]?.id ?? ''
  for (const el of headings) {
    if (el.getBoundingClientRect().top <= HEADER_OFFSET) current = el.id
    else break
  }
  activeId.value = current

  const body = bodyEl.value
  if (body) {
    const rect = body.getBoundingClientRect()
    const total = rect.height - window.innerHeight + HEADER_OFFSET
    progress.value = total > 0 ? Math.min(1, Math.max(0, (HEADER_OFFSET - rect.top) / total)) : 1
  }
}
const onScroll = () => {
  if (!raf) raf = requestAnimationFrame(measure)
}

function jumpTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  activeId.value = id
  tocOpen.value = false
}
const tocOpen = ref(false)

// ---------- 评论懒加载 ----------
const commentsAnchor = ref<HTMLElement | null>(null)
const showComments = ref(false)
const commentCount = ref<number | null>(null)
let io: IntersectionObserver | null = null

onMounted(async () => {
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll, { passive: true })

  if (commentsAnchor.value && 'IntersectionObserver' in window) {
    io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          showComments.value = true
          io?.disconnect()
        }
      },
      { rootMargin: '400px 0px' },
    )
    io.observe(commentsAnchor.value)
  } else {
    showComments.value = true
  }

  await load()
})

async function load() {
  loadState.value = 'loading'
  let d: ProjectDetail | null
  try {
    d = await fetchProject(props.id)
  } catch {
    loadState.value = 'error'
    return
  }
  if (!d) {
    loadState.value = 'notfound'
    return
  }
  detail.value = d
  loadState.value = 'ready'
  void recordView(d.id).then((views) => {
    if (views !== null && detail.value) detail.value.views = views
  })
  const src = d.body
  if (!src.trim()) {
    status.value = 'missing'
    return
  }
  const rendered = renderMarkdown(src)
  html.value = rendered.html
  toc.value = rendered.toc
  // 中文约 400 字/分钟
  readMinutes.value = Math.max(1, Math.round(src.length / 400))
  status.value = 'ready'
  await nextTick()
  measure()
}

// ---------- README 徽章面板（仅作者可见）----------
const isAuthor = computed(() => !!id.value && id.value === project.value?.author)
const badgeOpen = ref(false)
const badgeSheet = ref(false)
/** 从过审通知进入时显示上线提示；手动打开不显示 */
const badgeFromInbox = ref(false)
function openBadge() {
  badgeFromInbox.value = false
  if (isNarrow.value) badgeSheet.value = true
  else badgeOpen.value = !badgeOpen.value
}
watch([badgeOpen, badgeSheet], ([a, b]) => {
  if (!a && !b) badgeFromInbox.value = false
})

// `#/p/:id?badge`：登录状态与项目详情都就绪后，作者本人自动展开一次，然后立即从地址栏去掉参数，
// 刷新、返回或分享链接都不会再弹出
const { query, path, replace } = useRoute()
watch(
  [() => query.value.has('badge'), accountReady, loadState],
  ([wanted, ready, state]) => {
    if (!wanted || !ready || state === 'loading') return
    if (isAuthor.value && project.value?.url) {
      badgeFromInbox.value = true
      if (isNarrow.value) badgeSheet.value = true
      else badgeOpen.value = true
    }
    const rest = new URLSearchParams(query.value)
    rest.delete('badge')
    const q = rest.toString()
    replace(q ? `${path.value}?${q}` : path.value)
  },
  { immediate: true, flush: 'post' },
)

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
  cancelAnimationFrame(raf)
  io?.disconnect()
  actionsIo?.disconnect()
})
</script>

<template>
  <div v-if="!project && loadState === 'error'" class="article-layout">
    <div class="empty-state article-missing">
      <div class="empty-icon"><AppIcon name="alert" /></div>
      <p class="empty-title">{{ t('projectLoadError') }}</p>
      <button type="button" class="btn" @click="load">{{ t('retry') }}</button>
    </div>
  </div>

  <div v-else-if="!project && loadState === 'loading'" class="article-layout" aria-busy="true">
    <div class="article-main">
      <div class="box article-card md-skeleton article-loading"><span v-for="w in [40, 92, 100, 78]" :key="w" :style="{ width: `${w}%` }" /></div>
    </div>
  </div>

  <div v-else-if="!project" class="article-layout">
    <div class="empty-state article-missing">
      <div class="empty-icon"><AppIcon name="inbox" /></div>
      <p class="empty-title">{{ t('projectNotFound') }}</p>
      <p class="empty-sub">{{ t('projectNotFoundSub') }}</p>
      <a :href="HOME_HREF" class="btn">{{ t('backToList') }}</a>
    </div>
  </div>

  <div v-else class="article-layout">
    <div class="read-progress" :style="{ transform: `scaleX(${progress})` }" aria-hidden="true" />

    <!-- 左：目录 -->
    <aside class="article-toc">
      <a :href="HOME_HREF" class="back-link"><AppIcon name="arrow-left" size="sm" />{{ t('backToList') }}</a>
      <template v-if="toc.length">
        <h2 class="side-title"><AppIcon name="list" size="sm" />{{ t('toc') }}</h2>
        <ArticleToc :items="toc" :active-id="activeId" @jump="jumpTo" />
      </template>
    </aside>

    <!-- 中：文章 + 评论 -->
    <div class="article-main">
      <a :href="HOME_HREF" class="back-link back-link-inline"><AppIcon name="arrow-left" size="sm" />{{ t('backToList') }}</a>

      <div v-if="favoriteError" class="flash flash-danger article-flash" role="alert">
        <AppIcon name="alert" size="sm" />
        <span class="grow">{{ favoriteError }}</span>
        <button type="button" class="flash-close" :aria-label="t('close')" @click="favoriteError = ''"><AppIcon name="x" size="sm" /></button>
      </div>

      <article class="box article-card">
        <header class="article-head">
          <div class="article-bar">
            <span class="article-repo">
              <AppIcon :name="isArticle(project) ? 'file-text' : 'repo'" class="muted" />
              <span class="truncate"><span class="owner">{{ project.owner }} / </span><strong>{{ project.name }}</strong></span>
              <span class="label">{{ project.category }}</span>
            </span>
            <div ref="actionsEl" class="article-actions">
              <a v-if="project.url" class="btn btn-primary" :href="project.url" target="_blank" rel="noopener noreferrer">
                <AppIcon name="external-link" size="sm" />{{ t('visit') }}
              </a>
              <button v-if="isAuthor && project.url" type="button" class="btn badge-btn" :class="{ 'is-active': badgeOpen }" :title="t('badgePanelTitle')" @click="openBadge">
                <AppIcon name="award" size="sm" />{{ t('badgeBtn') }}
              </button>
              <div class="btn-group">
                <button
                  type="button"
                  class="btn star-toggle"
                  :class="{ pop: popping }"
                  :aria-pressed="favorited"
                  :title="favorited ? t('favoritedTitle') : t('favoriteTitle')"
                  :disabled="isBusy(project.id)"
                  @click="onFavorite"
                  @animationend="popping = false"
                >
                  <AppIcon name="bookmark" size="sm" />{{ favorited ? t('favorited') : t('favorite') }}
                </button>
                <span class="btn btn-count mono"><span class="article-count-text">{{ formatCompact(favoriteCount) }}</span></span>
              </div>
            </div>
          </div>

          <Transition name="badge-panel">
            <div v-if="isAuthor && badgeOpen" class="badge-panel">
              <div class="badge-panel-header">
                <span class="badge-panel-title">{{ t('badgePanelTitle') }}</span>
                <span class="badge-panel-desc">{{ t('badgePanelDesc') }}</span>
                <button type="button" class="badge-panel-close" :aria-label="t('close')" @click="badgeOpen = false"><AppIcon name="x" size="sm" /></button>
              </div>
              <p v-if="badgeFromInbox" class="badge-intro">{{ t('badgeInboxIntro') }}</p>
              <BadgeEmbed :id="project.id" :owner="project.owner" :name="project.name" />
            </div>
          </Transition>

          <h1 class="article-title">{{ project.title }}</h1>

          <div class="article-meta">
            <button type="button" class="meta-item meta-user" @click="emit('search', `author:@${project.author}`)">
              <UserAvatar :handle="project.author" :src="author?.avatarUrl" :size="20" />@{{ project.author }}
            </button>
            <span class="meta-item"><AppIcon name="calendar" size="sm" /><time class="mono" :datetime="project.publishedAt">{{ localDay(project.publishedAt) }}</time></span>
            <span v-if="readMinutes" class="meta-item"><AppIcon name="clock" size="sm" />{{ t('readingTime', { n: readMinutes }) }}</span>
            <span v-if="project.language.name" class="meta-item"><span class="lang-dot" :style="{ background: project.language.color }" />{{ project.language.name }}</span>
            <span v-if="project.url" class="meta-item" :title="t('githubStars')"><AppIcon name="star" size="sm" /><span class="mono">{{ formatCompact(project.stars) }}</span></span>
            <span v-if="project.url" class="meta-item"><AppIcon name="git-fork" size="sm" />{{ project.forks }}</span>
            <span class="meta-item"><AppIcon name="eye" size="sm" /><span class="mono article-count-text">{{ formatCompact(project.views) }}</span></span>
          </div>

          <div class="topics">
            <button v-for="tag in project.tags" :key="tag" type="button" class="topic" @click="emit('pickTag', tag)">
              {{ tag.toLowerCase() }}
            </button>
          </div>
        </header>

        <!-- 窄屏：目录折叠在正文上方 -->
        <div v-if="toc.length && !isNarrow" class="toc-inline">
          <button type="button" class="toc-inline-toggle" :aria-expanded="tocOpen" @click="tocOpen = !tocOpen">
            <span><AppIcon name="list" size="sm" />{{ t('toc') }}</span>
            <AppIcon name="chevron-down" size="sm" class="chevron" />
          </button>
          <div class="accordion" :class="{ 'is-open': tocOpen }">
            <div class="accordion-inner"><ArticleToc :items="toc" :active-id="activeId" @jump="jumpTo" /></div>
          </div>
        </div>

        <div ref="bodyEl" class="article-body">
          <div v-if="status === 'loading' || loadState === 'loading'" class="md-skeleton" :aria-label="t('loadingArticle')">
            <span v-for="w in [92, 100, 78, 96, 64]" :key="w" :style="{ width: `${w}%` }" />
          </div>
          <!-- renderMarkdown 的输出已经过白名单清洗，可安全渲染 -->
          <div v-else-if="status === 'ready'" class="markdown-body" v-html="html" />
          <div v-else class="markdown-body">
            <p class="muted">{{ t('articleMissing') }}</p>
            <p>
              <template v-for="(part, i) in outlineParts" :key="i">
                <code v-if="part.code">{{ part.text }}</code>
                <template v-else>{{ part.text }}</template>
              </template>
            </p>
          </div>
        </div>
      </article>

      <!-- 小屏：作者卡片紧接正文，读完即可关注 -->
      <AuthorCard
        v-if="author && isNarrow"
        :author="author"
        :project-count="authorProjectCount"
        @show-projects="emit('search', `author:@${project.author}`)"
      />

      <section ref="commentsAnchor" class="box comments" aria-labelledby="comments-title">
        <h2 id="comments-title" class="comments-title">
          <AppIcon name="message" />{{ t('comments') }}
          <span v-if="commentCount !== null" class="count-badge mono">{{ commentCount }}</span>
        </h2>
        <CommentSection v-if="showComments" :project-id="project.id" @count="commentCount = $event" />
        <div v-else class="md-skeleton"><span style="width: 60%" /><span style="width: 85%" /></div>
      </section>
    </div>

    <!-- 右：作者 + 相关推荐 -->
    <aside class="article-aside">
      <AuthorCard
        v-if="author && !isNarrow"
        :author="author"
        :project-count="authorProjectCount"
        @show-projects="emit('search', `author:@${project.author}`)"
      />
      <RelatedProjects :projects="related" />
    </aside>

    <!-- 小屏底部操作栏 -->
    <Transition name="mbar">
      <nav v-if="showBar" class="article-mbar" :aria-label="t('articleActions')">
        <button
          type="button"
          class="mbar-btn"
          :class="{ 'is-on': favorited }"
          :aria-pressed="favorited"
          :disabled="isBusy(project.id)"
          @click="onFavorite"
        >
          <AppIcon name="bookmark" size="sm" /><span>{{ favorited ? t('favorited') : t('favorite') }}</span><span class="mono count">{{ formatCompact(favoriteCount) }}</span>
        </button>
        <button type="button" class="mbar-btn" @click="goComments">
          <AppIcon name="message" size="sm" /><span>{{ t('comments') }}</span><span v-if="commentCount !== null" class="mono count">{{ commentCount }}</span>
        </button>
        <button v-if="toc.length" type="button" class="mbar-btn" aria-haspopup="dialog" @click="tocSheet = true">
          <AppIcon name="list" size="sm" /><span>{{ t('toc') }}</span>
        </button>
        <button v-if="isAuthor && project.url" type="button" class="mbar-btn" @click="badgeSheet = true">
          <AppIcon name="award" size="sm" /><span>{{ t('badgeBtn') }}</span>
        </button>
        <a v-if="project.url" class="mbar-btn mbar-visit" :href="project.url" target="_blank" rel="noopener noreferrer">
          <AppIcon name="external-link" size="sm" /><span>{{ t('visit') }}</span>
        </a>
      </nav>
    </Transition>
    <BottomSheet v-if="isNarrow && toc.length" v-model:open="tocSheet" :title="t('toc')">
      <ArticleToc :items="toc" :active-id="activeId" @jump="jumpFromSheet" />
    </BottomSheet>
    <BottomSheet v-if="isNarrow && isAuthor" v-model:open="badgeSheet" :title="t('badgePanelTitle')">
      <div class="badge-sheet-body">
        <p v-if="badgeFromInbox" class="badge-intro">{{ t('badgeInboxIntro') }}</p>
        <p class="badge-sheet-desc">{{ t('badgePanelDesc') }}</p>
        <BadgeEmbed :id="project.id" :owner="project.owner" :name="project.name" />
      </div>
    </BottomSheet>
  </div>
</template>
