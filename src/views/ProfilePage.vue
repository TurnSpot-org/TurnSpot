<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import LevelBadge from '../components/LevelBadge.vue'
import UserAvatar from '../components/UserAvatar.vue'
import { useProjects } from '../composables/useProjects'
import { followersOf, hasAuthor } from '../data/authors'
import { HOME_HREF, newHref, projectHref, settingsHref, userHref, type ProfileTab } from '../composables/useRoute'
import { useFollows } from '../composables/useFollows'
import { useFavorites } from '../composables/useFavorites'
import { toAuthor, useAccount, type PublicUser } from '../composables/useAccount'
import { api } from '../utils/api'
import { useI18n } from '../i18n'
import { localDay } from '../utils/date'
import { renderMarkdown } from '../utils/markdown'
import { shortUrl, socialLabel } from '../utils/links'
import type { IconName, Project } from '../types'
import '../styles/markdown.css'
import '../styles/profile.css'

const props = defineProps<{ handle: string; tab: ProfileTab }>()
const emit = defineEmits<{ pickTag: [tag: string] }>()

const { t, formatCompact } = useI18n()
const { following: myFollowing, isFollowing, toggleFollow } = useFollows()
const { favoritedIds, isFavorited, isBusy, toggleFavorite } = useFavorites()

const { id: me, me: account, authorOf } = useAccount()
const isSelf = computed(() => props.handle === me.value)
const getAuthor = authorOf

// 非演示作者、非本人：向服务端查询真实用户
const remote = ref<PublicUser | null>(null)
const loading = ref(false)
if (!isSelf.value && !hasAuthor(props.handle)) {
  loading.value = true
  api<{ user: PublicUser }>('GET', `/api/users/${encodeURIComponent(props.handle)}`)
    .then((r) => (remote.value = r.user))
    .catch(() => {})
    .finally(() => (loading.value = false))
}
/** 演示作者没有等级 */
const xp = computed(() => (isSelf.value ? (account.value?.xp ?? null) : (remote.value?.xp ?? null)))
const author = computed(() => (remote.value && !isSelf.value ? toAuthor(remote.value) : authorOf(props.handle)))

const { projects: allProjects } = useProjects()
const byNewest = (a: Project, b: Project) => b.publishedAt.localeCompare(a.publishedAt)
const owned = computed(() => allProjects.value.filter((p) => p.author === props.handle))
const projects = computed(() => owned.value.filter((p) => p.category !== 'Article').sort(byNewest))
const articles = computed(() => owned.value.filter((p) => p.category === 'Article').sort(byNewest))
const exists = computed(() => isSelf.value || !!remote.value || hasAuthor(props.handle) || owned.value.length > 0)

// ---------- 关注 ----------
const followed = computed(() => isFollowing(props.handle))
const followerHandles = computed(() => {
  const list = followersOf(props.handle)
  return followed.value && !isSelf.value ? [me.value, ...list] : list
})
const followingHandles = computed(() => (isSelf.value ? [...myFollowing.value] : author.value.following))
const followerCount = computed(() => Math.max(author.value.followers, followersOf(props.handle).length) + (followed.value ? 1 : 0))

// ---------- 收藏：默认公开，用户可在设置中关闭（关闭后只有本人可见） ----------
const favoritesVisible = computed(() => isSelf.value || remote.value?.showFavorites === true)
const fetchedFavorites = ref<number[]>([])
watch(
  [() => props.handle, favoritesVisible],
  async ([handle, visible]) => {
    fetchedFavorites.value = []
    if (!visible) return
    try {
      const r = await api<{ ids: number[] }>('GET', `/api/users/${encodeURIComponent(handle)}/favorites`)
      if (handle === props.handle) fetchedFavorites.value = r.ids
    } catch {
      // 读取失败时显示为空
    }
  },
  { immediate: true },
)
const favorites = computed(() => {
  let ids = fetchedFavorites.value
  // 本人：随收藏 / 取消即时更新，新收藏的排在最前
  if (isSelf.value) {
    const fresh = favoritedIds.value.filter((id) => !ids.includes(id)).reverse()
    ids = [...fresh, ...ids.filter((id) => isFavorited(id))]
  }
  return ids.map((id) => allProjects.value.find((p) => p.id === id)).filter((p): p is Project => !!p)
})

// ---------- 顶栏 ----------
const tabs = computed<{ id: ProfileTab; icon: IconName; label: string; count?: number }[]>(() => [
  { id: 'overview', icon: 'book-open', label: t('tabOverview') },
  { id: 'projects', icon: 'repo', label: t('tabProjects'), count: projects.value.length },
  { id: 'articles', icon: 'file-text', label: t('tabArticles'), count: articles.value.length },
  ...(favoritesVisible.value ? [{ id: 'favorites' as const, icon: 'bookmark' as const, label: t('tabFavorites'), count: favorites.value.length }] : []),
])

// ---------- 概览 ----------
const popular = computed(() => [...owned.value].sort((a, b) => b.stars - a.stars).slice(0, 6))

// ---------- 列表筛选 ----------
const query = ref('')
watch(() => props.tab, () => (query.value = ''))

function matches(p: Project, q: string) {
  const s = q.trim().toLowerCase()
  return !s || [p.name, p.title, p.outline, ...p.tags].some((x) => x.toLowerCase().includes(s))
}
const listSource = computed(() => (props.tab === 'articles' ? articles.value : props.tab === 'favorites' ? favorites.value : projects.value))
const listItems = computed(() => listSource.value.filter((p) => matches(p, query.value)))
const listTotal = computed(() => listSource.value.length)
const isArticleRow = (p: Project) => p.category === 'Article'

const stars = (p: Project) => p.stars
const outlineParts = (text: string) => text.split('`').map((part, i) => ({ text: part, code: i % 2 === 1 }))

// markdown-it 已禁用原始 HTML，输出可安全渲染
const readme = computed(() => (isSelf.value ? account.value?.readme : remote.value?.readme) ?? '')
const readmeHtml = computed(() => (readme.value.trim() ? renderMarkdown(readme.value).html : ''))
</script>

<template>
  <div v-if="loading" class="profile-layout profile-missing" aria-busy="true" />
  <div v-else-if="!exists" class="profile-layout profile-missing">
    <div class="empty-state">
      <div class="empty-icon"><AppIcon name="user" /></div>
      <p class="empty-title">{{ t('userNotFound') }}</p>
      <p class="empty-sub">{{ t('userNotFoundSub') }}</p>
      <a :href="HOME_HREF" class="btn">{{ t('backToList') }}</a>
    </div>
  </div>

  <template v-else>
    <nav class="profile-nav" :aria-label="author.name">
      <div class="profile-nav-inner">
        <a
          v-for="item in tabs"
          :key="item.id"
          :href="userHref(handle, item.id)"
          class="profile-tab"
          :aria-current="tab === item.id ? 'page' : undefined"
        >
          <AppIcon :name="item.icon" size="sm" />
          <span>{{ item.label }}</span>
          <span v-if="item.count !== undefined" class="counter">{{ item.count }}</span>
        </a>
      </div>
    </nav>

    <div class="profile-layout">
      <!-- 左：个人信息 -->
      <aside class="profile-side">
        <div class="profile-card">
          <UserAvatar :handle="handle" :size="296" class="profile-avatar" />
          <h1 class="profile-names">
            <span v-if="author.name !== handle" class="profile-name">
              {{ author.name }}<LevelBadge v-if="xp !== null" :xp="xp" class="profile-level" />
            </span>
            <span class="profile-handle">
              {{ handle }}<LevelBadge v-if="xp !== null && author.name === handle" :xp="xp" class="profile-level" />
            </span>
          </h1>
        </div>

        <p v-if="author.bio" class="profile-bio">{{ author.bio }}</p>

        <a v-if="isSelf" :href="settingsHref()" class="btn profile-follow">{{ t('editProfile') }}</a>
        <button
          v-else
          type="button"
          class="btn profile-follow"
          :aria-pressed="followed"
          @click="toggleFollow(handle)"
        >
          <AppIcon v-if="followed" name="check" size="sm" />
          {{ followed ? t('following') : t('follow') }}
        </button>

        <div class="profile-social">
          <AppIcon name="user" size="sm" />
          <a :href="userHref(handle, 'followers')" :class="{ 'is-current': tab === 'followers' }">
            <strong>{{ formatCompact(followerCount) }}</strong> {{ t('followersLabel') }}
          </a>
          <span aria-hidden="true">·</span>
          <a :href="userHref(handle, 'following')" :class="{ 'is-current': tab === 'following' }">
            <strong>{{ followingHandles.length }}</strong> {{ t('followingLabel') }}
          </a>
        </div>

        <ul v-if="author.location || author.uid || author.email || author.website || author.socials?.length" class="profile-details">
          <li v-if="author.location"><AppIcon name="globe" size="sm" />{{ author.location }}</li>
          <li v-if="author.uid" :title="t('uidTitle')"><AppIcon name="user" size="sm" />UID <span class="mono">{{ author.uid }}</span></li>
          <li v-if="author.email">
            <AppIcon name="mail" size="sm" />
            <a :href="`mailto:${author.email}`">{{ author.email }}</a>
          </li>
          <li v-if="author.website">
            <AppIcon name="link-2" size="sm" />
            <a :href="author.website" target="_blank" rel="noopener noreferrer nofollow">{{ shortUrl(author.website) }}</a>
          </li>
          <li v-for="url in author.socials" :key="url">
            <AppIcon name="external-link" size="sm" />
            <a :href="url" target="_blank" rel="noopener noreferrer nofollow me">{{ socialLabel(url) }}</a>
          </li>
        </ul>
      </aside>

      <!-- 右：标签内容 -->
      <div class="profile-main">
        <!-- 概览 -->
        <template v-if="tab === 'overview'">
          <section v-if="readmeHtml" class="profile-readme">
            <div class="profile-readme-head mono">
              <span>{{ handle }} / README.md</span>
              <a v-if="isSelf" :href="settingsHref()" class="profile-readme-edit" :aria-label="t('editProfile')" :title="t('editProfile')">
                <AppIcon name="pen-tool" size="sm" />
              </a>
            </div>
            <div class="markdown-body" v-html="readmeHtml" />
          </section>

          <section>
            <h2 class="profile-section-title">{{ t('popularProjects') }}</h2>
            <ol v-if="popular.length" class="pinned-grid">
              <li v-for="p in popular" :key="p.id" class="pinned-item">
                <div class="pinned-head">
                  <AppIcon :name="p.category === 'Article' ? 'file-text' : 'repo'" size="sm" class="muted" />
                  <a :href="projectHref(p.id)" class="pinned-name truncate">{{ p.name }}</a>
                  <span class="label">{{ p.category }}</span>
                </div>
                <p class="pinned-desc">{{ p.title }}</p>
                <div class="row-meta">
                  <span class="meta-item"><span class="lang-dot" :style="{ background: p.language.color }" />{{ p.language.name }}</span>
                  <span v-if="p.url" class="meta-item" :title="t('githubStars')"><AppIcon name="star" size="sm" />{{ formatCompact(stars(p)) }}</span>
                  <span v-if="p.url" class="meta-item"><AppIcon name="git-fork" size="sm" />{{ p.forks }}</span>
                </div>
              </li>
            </ol>
            <p v-else class="profile-blank">{{ t('noProjects', { user: handle }) }}</p>
          </section>

          <section class="profile-activity">
            <h2 class="profile-section-title">{{ t('recentActivity') }}</h2>
            <ol v-if="owned.length" class="activity-list">
              <li v-for="p in [...owned].sort(byNewest)" :key="p.id" class="activity-item">
                <span class="activity-icon"><AppIcon :name="p.category === 'Article' ? 'file-text' : 'repo'" size="sm" /></span>
                <div class="activity-body">
                  <div class="activity-line">
                    <span>{{ p.category === 'Article' ? t('publishedArticle') : t('publishedProject') }}</span>
                    <a :href="projectHref(p.id)" class="activity-link">{{ p.owner }}/{{ p.name }}</a>
                    <time class="activity-date mono" :datetime="p.publishedAt">{{ localDay(p.publishedAt) }}</time>
                  </div>
                  <p class="activity-title">{{ p.title }}</p>
                </div>
              </li>
            </ol>
            <p v-else class="profile-blank">{{ t('noActivity') }}</p>
          </section>
        </template>

        <!-- 项目 / 文章 -->
        <template v-else-if="tab === 'projects' || tab === 'articles' || (tab === 'favorites' && favoritesVisible)">
          <div v-if="listTotal" class="profile-filter">
            <label class="filter-input">
              <AppIcon name="search" size="sm" />
              <input
                v-model="query"
                type="search"
                :placeholder="tab === 'articles' ? t('findArticle') : tab === 'favorites' ? t('findFavorite') : t('findProject')"
                :aria-label="tab === 'articles' ? t('findArticle') : tab === 'favorites' ? t('findFavorite') : t('findProject')"
              />
            </label>
          </div>

          <ul v-if="listItems.length" class="row-list">
            <li v-for="p in listItems" :key="p.id" class="row-item">
              <div class="row-main">
                <h3 class="row-title">
                  <a :href="projectHref(p.id)">{{ isArticleRow(p) ? p.title : p.name }}</a>
                  <span v-if="!isArticleRow(p)" class="label">{{ p.category }}</span>
                </h3>
                <p class="row-desc">{{ isArticleRow(p) ? `${p.owner}/${p.name}` : p.title }}</p>
                <p v-if="p.outline" class="row-outline">
                  <template v-for="(part, i) in outlineParts(p.outline)" :key="i">
                    <code v-if="part.code">{{ part.text }}</code>
                    <template v-else>{{ part.text }}</template>
                  </template>
                </p>
                <div class="topics">
                  <button v-for="tag in p.tags" :key="tag" type="button" class="topic" @click="emit('pickTag', tag)">
                    {{ tag.toLowerCase() }}
                  </button>
                </div>
                <div class="row-meta">
                  <span v-if="!isArticleRow(p) && p.language.name" class="meta-item"><span class="lang-dot" :style="{ background: p.language.color }" />{{ p.language.name }}</span>
                  <span v-if="p.url" class="meta-item" :title="t('githubStars')"><AppIcon name="star" size="sm" />{{ formatCompact(stars(p)) }}</span>
                  <span v-if="p.url" class="meta-item"><AppIcon name="git-fork" size="sm" />{{ p.forks }}</span>
                  <a v-if="tab === 'favorites'" :href="userHref(p.author)" class="meta-item">@{{ p.author }}</a>
                  <span class="meta-item"><AppIcon name="eye" size="sm" />{{ formatCompact(p.views) }}</span>
                  <span class="meta-item">{{ t('publishedOn', { d: localDay(p.publishedAt) }) }}</span>
                </div>
              </div>
              <button
                type="button"
                class="btn btn-sm row-star"
                :aria-pressed="isFavorited(p.id)"
                :title="isFavorited(p.id) ? t('favoritedTitle') : t('favoriteTitle')"
                :disabled="isBusy(p.id)"
                @click="toggleFavorite(p).catch(() => {})"
              >
                <AppIcon name="bookmark" size="sm" />{{ isFavorited(p.id) ? t('favorited') : t('favorite') }}
              </button>
            </li>
          </ul>

          <p v-else-if="listTotal" class="profile-blank">{{ t('noResults', { q: query.trim() }) }}</p>
          <div v-else-if="tab === 'favorites'" class="empty-state">
            <div class="empty-icon"><AppIcon name="bookmark" /></div>
            <p class="empty-title">{{ isSelf ? t('noFavoritesSelf') : t('noFavorites', { user: handle }) }}</p>
          </div>
          <div v-else class="empty-state">
            <div class="empty-icon"><AppIcon :name="tab === 'articles' ? 'file-text' : 'repo'" /></div>
            <p class="empty-title">{{ t(tab === 'articles' ? 'noArticles' : 'noProjects', { user: handle }) }}</p>
            <a v-if="isSelf" :href="newHref(tab === 'articles' ? 'article' : 'project')" class="btn btn-primary empty-action">
              <AppIcon name="plus" size="sm" />{{ tab === 'articles' ? t('newArticle') : t('newProject') }}
            </a>
          </div>
        </template>

        <!-- 收藏未公开 -->
        <div v-else-if="tab === 'favorites'" class="empty-state">
          <div class="empty-icon"><AppIcon name="bookmark" /></div>
          <p class="empty-title">{{ t('favoritesHidden', { user: handle }) }}</p>
        </div>

        <!-- 关注者 / 正在关注 -->
        <template v-else>
          <ul v-if="(tab === 'followers' ? followerHandles : followingHandles).length" class="row-list user-list">
            <li v-for="h in tab === 'followers' ? followerHandles : followingHandles" :key="h" class="user-item">
              <a :href="userHref(h)" class="user-avatar-link" tabindex="-1"><UserAvatar :handle="h" :size="48" /></a>
              <div class="user-body">
                <a :href="userHref(h)" class="user-names">
                  <strong>{{ getAuthor(h).name }}</strong>
                  <span class="muted">{{ h }}</span>
                </a>
                <p v-if="getAuthor(h).bio" class="user-bio">{{ getAuthor(h).bio }}</p>
                <p v-if="getAuthor(h).location" class="user-loc"><AppIcon name="globe" size="sm" />{{ getAuthor(h).location }}</p>
              </div>
              <button
                v-if="h !== me"
                type="button"
                class="btn btn-sm"
                :aria-pressed="isFollowing(h)"
                @click="toggleFollow(h)"
              >
                {{ isFollowing(h) ? t('following') : t('follow') }}
              </button>
            </li>
          </ul>
          <div v-else class="empty-state">
            <div class="empty-icon"><AppIcon name="user" /></div>
            <p class="empty-title">{{ tab === 'followers' ? t('noFollowers') : t('noFollowing') }}</p>
          </div>
        </template>
      </div>
    </div>
  </template>
</template>
