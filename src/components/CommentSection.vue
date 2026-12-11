<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import UserAvatar from './UserAvatar.vue'
import CommentComposer from './CommentComposer.vue'
import { useAccount } from '../composables/useAccount'
import { loginHref, userHref, useRoute } from '../composables/useRoute'
import { useI18n } from '../i18n'
import { api } from '../utils/api'
import { apiMessage } from '../utils/apiMessage'
import { DEVICE_INFO, geoName } from '../utils/geo'
import type { CommentItem } from '../types'

const props = defineProps<{ projectId: number }>()
const emit = defineEmits<{ count: [n: number] }>()

const { t, lang, formatRelative } = useI18n()
const { id: me, self, earn } = useAccount()
const { path, navigate } = useRoute()

/** 回复默认只显示前几条，其余折叠 */
const REPLY_PREVIEW = 3

// ---------- 加载 ----------
const items = ref<CommentItem[]>([])
const status = ref<'loading' | 'ready' | 'error'>('loading')

async function load() {
  status.value = 'loading'
  try {
    items.value = (await api<{ comments: CommentItem[] }>('GET', `/api/projects/${props.projectId}/comments`)).comments
    status.value = 'ready'
  } catch {
    status.value = 'error'
  }
}
void load()
// 登录 / 退出后重新获取「是否已点赞」
watch(me, () => void load())

/** 顶层评论 + 各自的回复（接口按时间正序返回） */
const threads = computed(() => {
  const replies = new Map<number, CommentItem[]>()
  for (const c of items.value) if (c.parentId !== null) (replies.get(c.parentId) ?? replies.set(c.parentId, []).get(c.parentId)!).push(c)
  return items.value.filter((c) => c.parentId === null).map((c) => ({ comment: c, replies: replies.get(c.id) ?? [] }))
})
watch(() => (status.value === 'ready' ? items.value.length : null), (n) => n !== null && emit('count', n), { immediate: true })

const expanded = ref(new Set<number>())
const visibleReplies = (thread: { comment: CommentItem; replies: CommentItem[] }) =>
  expanded.value.has(thread.comment.id) ? thread.replies : thread.replies.slice(0, REPLY_PREVIEW)

// ---------- 展示 ----------
const place = (c: CommentItem) => geoName(c.geo, lang.value)
const device = (c: CommentItem) => (c.device ? DEVICE_INFO[c.device] : null)
const displayName = (a: { handle: string; name: string }) => a.name || a.handle

function requireLogin() {
  if (self.value) return true
  navigate(loginHref(path.value))
  return false
}

// ---------- 发表 ----------
const composer = ref<InstanceType<typeof CommentComposer> | null>(null)
const posting = ref(false)
const postError = ref('')

async function post(body: string) {
  posting.value = true
  postError.value = ''
  try {
    const { comment } = await api<{ comment: CommentItem }>('POST', `/api/projects/${props.projectId}/comments`, { json: { body } })
    items.value = [...items.value, comment]
    earn('comment', props.projectId)
    composer.value?.clear()
  } catch (e) {
    postError.value = apiMessage(e, t)
  } finally {
    posting.value = false
  }
}

// ---------- 回复：同一时间只展开一个回复框，出现在该楼层末尾 ----------
const replyTarget = ref<CommentItem | null>(null)
const replying = ref(false)
const replyError = ref('')
const replyThreadId = computed(() => (replyTarget.value ? (replyTarget.value.parentId ?? replyTarget.value.id) : null))

function startReply(c: CommentItem) {
  if (!requireLogin()) return
  replyTarget.value = replyTarget.value?.id === c.id ? null : c
  replyError.value = ''
  // 回复框在楼层末尾，确保折叠的回复展开，回复框可见
  if (replyTarget.value) expanded.value = new Set(expanded.value).add(replyThreadId.value!)
}

async function sendReply(body: string) {
  const target = replyTarget.value
  if (!target) return
  replying.value = true
  replyError.value = ''
  try {
    const { comment } = await api<{ comment: CommentItem }>('POST', `/api/projects/${props.projectId}/comments`, { json: { body, replyTo: target.id } })
    items.value = [...items.value, comment]
    earn('comment', props.projectId)
    replyTarget.value = null
    await nextTick()
    document.getElementById(`comment-${comment.id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  } catch (e) {
    replyError.value = apiMessage(e, t)
  } finally {
    replying.value = false
  }
}

// ---------- 点赞（先更新界面，失败时回滚） ----------
async function toggleLike(c: CommentItem) {
  if (!requireLogin()) return
  const prev = { likes: c.likes, liked: c.liked }
  c.liked = !prev.liked
  c.likes = prev.likes + (c.liked ? 1 : -1)
  try {
    Object.assign(c, await api<{ likes: number; liked: boolean }>(c.liked ? 'PUT' : 'DELETE', `/api/comments/${c.id}/like`))
  } catch {
    Object.assign(c, prev)
  }
}

// ---------- 删除 ----------
async function remove(c: CommentItem, replyCount: number) {
  if (!confirm(replyCount ? t('deleteCommentConfirmReplies', { n: replyCount }) : t('deleteCommentConfirm'))) return
  try {
    await api('DELETE', `/api/comments/${c.id}`)
    items.value = items.value.filter((x) => x.id !== c.id && x.parentId !== c.id)
    if (replyTarget.value && (replyTarget.value.id === c.id || replyTarget.value.parentId === c.id)) replyTarget.value = null
  } catch (e) {
    alert(apiMessage(e, t))
  }
}
</script>

<template>
  <div class="comments-body">
    <CommentComposer
      v-if="self"
      ref="composer"
      :placeholder="t('commentPlaceholder')"
      :submit-label="t('commentSubmit')"
      :busy="posting"
      :error="postError"
      @submit="post"
    />
    <div v-else class="comment-signin">
      <span class="muted">{{ t('commentSignIn') }}</span>
      <a :href="loginHref(path)" class="btn btn-sm">{{ t('signIn') }}</a>
    </div>

    <div v-if="status === 'loading'" class="md-skeleton comment-loading"><span style="width: 60%" /><span style="width: 85%" /></div>
    <p v-else-if="status === 'error'" class="comment-empty muted">
      {{ t('commentLoadFailed') }} <button type="button" class="link-btn" @click="load">{{ t('retry') }}</button>
    </p>

    <template v-else>
      <TransitionGroup tag="ol" name="comment" class="comment-list">
        <li v-for="th in threads" :id="`comment-${th.comment.id}`" :key="th.comment.id" class="comment">
          <a :href="userHref(th.comment.author.handle)" class="comment-avatar" tabindex="-1">
            <UserAvatar :handle="th.comment.author.handle" :src="th.comment.author.avatarUrl" :size="32" />
          </a>
          <div class="comment-main">
            <!-- 顶层评论与回复共用同一套头部 / 正文 / 操作 -->
            <template v-for="c in [th.comment]" :key="c.id">
              <div class="comment-head">
                <a :href="userHref(c.author.handle)" class="comment-author">{{ displayName(c.author) }}</a>
                <span v-if="c.author.name && c.author.name !== c.author.handle" class="muted">@{{ c.author.handle }}</span>
                <span v-if="c.author.handle === me" class="label">{{ t('you') }}</span>
                <time class="muted" :datetime="c.createdAt" :title="new Date(c.createdAt).toLocaleString()">{{ formatRelative(c.createdAt) }}</time>
              </div>
              <p class="comment-text">{{ c.body }}</p>
              <div class="comment-foot">
                <div class="comment-actions">
                  <button type="button" class="comment-act" :class="{ 'is-liked': c.liked }" :aria-pressed="c.liked" :aria-label="t('like')" @click="toggleLike(c)">
                    <AppIcon name="heart" size="sm" /><span class="mono">{{ c.likes }}</span>
                  </button>
                  <button type="button" class="comment-act" :aria-expanded="replyTarget?.id === c.id" @click="startReply(c)">
                    <AppIcon name="reply" size="sm" />{{ t('reply') }}
                  </button>
                  <button v-if="c.author.handle === me" type="button" class="comment-act danger" @click="remove(c, th.replies.length)">
                    <AppIcon name="trash" size="sm" />{{ t('deleteComment') }}
                  </button>
                </div>
                <span class="comment-meta muted">
                  <span v-if="device(c)" class="comment-meta-item"><AppIcon :name="device(c)!.icon" size="sm" />{{ device(c)!.label }}</span>
                  <span class="comment-meta-item"><AppIcon name="map-pin" size="sm" />{{ place(c) || t('geoUnknown') }}</span>
                </span>
              </div>
            </template>

            <ol v-if="th.replies.length || replyThreadId === th.comment.id" class="reply-list">
              <li v-for="r in visibleReplies(th)" :id="`comment-${r.id}`" :key="r.id" class="comment is-reply">
                <a :href="userHref(r.author.handle)" class="comment-avatar" tabindex="-1">
                  <UserAvatar :handle="r.author.handle" :src="r.author.avatarUrl" :size="24" />
                </a>
                <div class="comment-main">
                  <div class="comment-head">
                    <a :href="userHref(r.author.handle)" class="comment-author">{{ displayName(r.author) }}</a>
                    <span v-if="r.author.handle === me" class="label">{{ t('you') }}</span>
                    <time class="muted" :datetime="r.createdAt" :title="new Date(r.createdAt).toLocaleString()">{{ formatRelative(r.createdAt) }}</time>
                  </div>
                  <p class="comment-text">
                    <span v-if="r.replyTo" class="reply-to">{{ t('replyToPrefix') }}<a :href="userHref(r.replyTo.handle)">@{{ displayName(r.replyTo) }}</a>{{ t('replyToSep') }}</span>{{ r.body }}
                  </p>
                  <div class="comment-foot">
                    <div class="comment-actions">
                      <button type="button" class="comment-act" :class="{ 'is-liked': r.liked }" :aria-pressed="r.liked" :aria-label="t('like')" @click="toggleLike(r)">
                        <AppIcon name="heart" size="sm" /><span class="mono">{{ r.likes }}</span>
                      </button>
                      <button type="button" class="comment-act" :aria-expanded="replyTarget?.id === r.id" @click="startReply(r)">
                        <AppIcon name="reply" size="sm" />{{ t('reply') }}
                      </button>
                      <button v-if="r.author.handle === me" type="button" class="comment-act danger" @click="remove(r, 0)">
                        <AppIcon name="trash" size="sm" />{{ t('deleteComment') }}
                      </button>
                    </div>
                    <span class="comment-meta muted">
                      <span v-if="device(r)" class="comment-meta-item"><AppIcon :name="device(r)!.icon" size="sm" />{{ device(r)!.label }}</span>
                      <span class="comment-meta-item"><AppIcon name="map-pin" size="sm" />{{ place(r) || t('geoUnknown') }}</span>
                    </span>
                  </div>
                </div>
              </li>

              <li v-if="th.replies.length > REPLY_PREVIEW" class="reply-toggle">
                <button
                  type="button"
                  class="link-btn"
                  @click="expanded.has(th.comment.id) ? expanded.delete(th.comment.id) : expanded.add(th.comment.id)"
                >
                  {{ expanded.has(th.comment.id) ? t('collapseReplies') : t('showMoreReplies', { n: th.replies.length - REPLY_PREVIEW }) }}
                </button>
              </li>

              <li v-if="replyTarget && replyThreadId === th.comment.id" class="reply-composer">
                <CommentComposer
                  :key="replyTarget.id"
                  compact
                  autofocus
                  :placeholder="t('replyPlaceholder', { user: displayName(replyTarget.author) })"
                  :submit-label="t('reply')"
                  :busy="replying"
                  :error="replyError"
                  @submit="sendReply"
                  @cancel="replyTarget = null"
                />
              </li>
            </ol>
          </div>
        </li>
      </TransitionGroup>
      <p v-if="!threads.length" class="comment-empty muted">{{ t('commentEmpty') }}</p>
    </template>
  </div>
</template>
