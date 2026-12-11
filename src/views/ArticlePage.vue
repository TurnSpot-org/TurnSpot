<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import UserAvatar from '../components/UserAvatar.vue'
import ArticleToc from '../components/ArticleToc.vue'
import AuthorCard from '../components/AuthorCard.vue'
import RelatedProjects from '../components/RelatedProjects.vue'
import { PROJECTS } from '../data/projects'
import { getAuthor } from '../data/authors'
import { loadArticle } from '../data/articles'
import { HOME_HREF } from '../composables/useRoute'
import { useStars } from '../composables/useStars'
import { useAccount } from '../composables/useAccount'
import { READ_MS } from '../../shared/rules'
import { useI18n } from '../i18n'
import { daysAgoStr } from '../utils/date'
import { renderMarkdown, type TocItem } from '../utils/markdown'
import '../styles/markdown.css'
import '../styles/article.css'

// 评论区滚动到附近时才加载
const CommentSection = defineAsyncComponent(() => import('../components/CommentSection.vue'))

const props = defineProps<{ id: number }>()
const emit = defineEmits<{ pickTag: [tag: string]; search: [query: string] }>()

const { t, formatCompact } = useI18n()
const { isStarred, toggleStar } = useStars()

const project = computed(() => PROJECTS.find((p) => p.id === props.id))

// 停留超过 10 秒记为阅读
const { earn } = useAccount()
watch(
  () => project.value?.id,
  (id, _, onCleanup) => {
    if (id === undefined) return
    const timer = setTimeout(() => earn('read', id), READ_MS)
    onCleanup(() => clearTimeout(timer))
  },
  { immediate: true },
)
const author = computed(() => (project.value ? getAuthor(project.value.owner) : null))
const authorProjectCount = computed(() => PROJECTS.filter((p) => p.owner === project.value?.owner).length)

/** 相关推荐：同分类 + 共同标签加权 */
const related = computed(() => {
  const cur = project.value
  if (!cur) return []
  return PROJECTS.filter((p) => p.id !== cur.id)
    .map((p) => ({
      p,
      score: (p.category === cur.category ? 3 : 0) + p.tags.filter((tag) => cur.tags.includes(tag)).length * 2 + (p.owner === cur.owner ? 1 : 0),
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

// ---------- Star ----------
const starred = computed(() => !!project.value && isStarred(project.value.id))
const starCount = computed(() => (project.value?.stars ?? 0) + (starred.value ? 1 : 0))
const popping = ref(false)
function onStar() {
  if (!project.value) return
  toggleStar(project.value.id)
  popping.value = false
  requestAnimationFrame(() => (popping.value = true))
}
const visitUrl = computed(() => (project.value ? `https://github.com/${project.value.owner}/${project.value.name}` : '#'))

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

  const p = project.value
  if (!p) return
  const src = await loadArticle(p.name)
  if (src == null) {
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
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
  cancelAnimationFrame(raf)
  io?.disconnect()
})
</script>

<template>
  <div v-if="!project" class="article-layout">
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

      <article class="box article-card">
        <header class="article-head">
          <div class="article-bar">
            <span class="article-repo">
              <AppIcon name="repo" class="muted" />
              <span class="truncate"><span class="owner">{{ project.owner }} / </span><strong>{{ project.name }}</strong></span>
              <span class="label">{{ project.category }}</span>
            </span>
            <div class="article-actions">
              <a class="btn btn-primary" :href="visitUrl" target="_blank" rel="noopener noreferrer">
                <AppIcon name="external-link" size="sm" />{{ t('visit') }}
              </a>
              <div class="btn-group">
                <button
                  type="button"
                  class="btn star-toggle"
                  :class="{ pop: popping }"
                  :aria-pressed="starred"
                  @click="onStar"
                  @animationend="popping = false"
                >
                  <AppIcon name="star" size="sm" />{{ starred ? t('starred') : t('star') }}
                </button>
                <span class="btn btn-count mono"><span class="article-count-text">{{ formatCompact(starCount) }}</span></span>
              </div>
            </div>
          </div>

          <h1 class="article-title">{{ project.title }}</h1>

          <div class="article-meta">
            <button type="button" class="meta-item meta-user" @click="emit('search', `author:@${project.owner}`)">
              <UserAvatar :handle="project.owner" :size="20" />@{{ project.owner }}
            </button>
            <span class="meta-item"><AppIcon name="calendar" size="sm" /><span class="mono">{{ daysAgoStr(project.daysAgo) }}</span></span>
            <span v-if="readMinutes" class="meta-item"><AppIcon name="clock" size="sm" />{{ t('readingTime', { n: readMinutes }) }}</span>
            <span class="meta-item"><span class="lang-dot" :style="{ background: project.language.color }" />{{ project.language.name }}</span>
            <span class="meta-item"><AppIcon name="git-fork" size="sm" />{{ project.forks }}</span>
            <span class="meta-item"><AppIcon name="eye" size="sm" /><span class="mono article-count-text">{{ formatCompact(project.views) }}</span></span>
          </div>

          <div class="topics">
            <button v-for="tag in project.tags" :key="tag" type="button" class="topic" @click="emit('pickTag', tag)">
              {{ tag.toLowerCase() }}
            </button>
          </div>
        </header>

        <!-- 窄屏：目录折叠在正文上方 -->
        <div v-if="toc.length" class="toc-inline">
          <button type="button" class="toc-inline-toggle" :aria-expanded="tocOpen" @click="tocOpen = !tocOpen">
            <span><AppIcon name="list" size="sm" />{{ t('toc') }}</span>
            <AppIcon name="chevron-down" size="sm" class="chevron" />
          </button>
          <div class="accordion" :class="{ 'is-open': tocOpen }">
            <div class="accordion-inner"><ArticleToc :items="toc" :active-id="activeId" @jump="jumpTo" /></div>
          </div>
        </div>

        <div ref="bodyEl" class="article-body">
          <div v-if="status === 'loading'" class="md-skeleton" :aria-label="t('loadingArticle')">
            <span v-for="w in [92, 100, 78, 96, 64]" :key="w" :style="{ width: `${w}%` }" />
          </div>
          <!-- markdown-it 已禁用原始 HTML，输出可安全渲染 -->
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
        v-if="author"
        :author="author"
        :project-count="authorProjectCount"
        @show-projects="emit('search', `author:@${project.owner}`)"
      />
      <RelatedProjects :projects="related" />
    </aside>
  </div>
</template>
