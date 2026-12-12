import { computed, readonly, ref, watch } from 'vue'
import { DWELL_MS, SUBMIT_MIN_LEVEL, levelOf, type XpKind } from '../../shared/rules'
import { cachedUser } from './useUsers'
import { api } from '../utils/api'
import type { Author } from '../types'

/** 当前登录用户（含私有字段） */
export interface Me {
  handle: string
  name: string
  bio: string
  email: string
  showEmail: boolean
  /** 个人主页公开收藏 */
  showFavorites: boolean
  website: string
  socials: string[]
  location: string
  avatarUrl: string | null
  readme: string
  githubLogin: string
  interests: string[]
  /** 服务端配置的管理员 */
  admin: boolean
  xp: number
  /** 注册序号 */
  uid: number
  createdAt: number
}

/** 公开主页资料；关注数只在 /api/users/:handle 中返回 */
export type PublicUser = Omit<Me, 'showEmail' | 'interests' | 'admin'> & { followers?: number; following?: number }

export type ProfilePatch = Partial<Pick<Me, 'name' | 'bio' | 'email' | 'showEmail' | 'showFavorites' | 'website' | 'socials' | 'location' | 'readme'>>

export type XpStatus = { xp: number; today: XpKind[] }

export type HandleStatus = { available: true } | { available: false; reason: 'empty' | 'length' | 'format' | 'reserved' | 'taken' }

/** 注销时保留的设备偏好 */
const DEVICE_KEYS = new Set(['ts:theme', 'ts:lang', 'ts:cookie-notice'])

const me = ref<Me | null>(null)
/** 已向服务端确认过登录状态 */
const ready = ref(false)
let pending: Promise<void> | null = null

function refresh(): Promise<void> {
  pending ??= api<{ user: Me | null }>('GET', '/api/me')
    .then((r) => void (me.value = r.user))
    .catch(() => void (me.value = null))
    .finally(() => {
      ready.value = true
      pending = null
    })
  return pending
}
void refresh()

export function toAuthor(u: PublicUser & { showEmail?: boolean }): Author {
  return {
    handle: u.handle,
    name: u.name || u.handle,
    bio: u.bio,
    followers: u.followers ?? 0,
    following: u.following ?? 0,
    location: u.location || undefined,
    website: u.website || undefined,
    socials: u.socials,
    email: (u.showEmail ?? true) && u.email ? u.email : undefined,
    avatarUrl: u.avatarUrl,
    uid: u.uid,
  }
}

async function saveProfile(patch: ProfilePatch) {
  me.value = (await api<{ user: Me }>('PATCH', '/api/me/profile', { json: patch })).user
}

async function uploadAvatar(file: Blob) {
  const form = new FormData()
  form.append('file', file, 'avatar')
  const { avatarUrl } = await api<{ avatarUrl: string }>('POST', '/api/me/avatar', { form })
  if (me.value) me.value = { ...me.value, avatarUrl }
}

async function removeAvatar() {
  await api('DELETE', '/api/me/avatar')
  if (me.value) me.value = { ...me.value, avatarUrl: null }
}

async function saveInterests(tags: string[]) {
  const { interests } = await api<{ interests: string[] }>('PUT', '/api/me/interests', { json: { tags } })
  if (me.value) me.value = { ...me.value, interests }
}

const checkHandle = (handle: string) => api<HandleStatus>('GET', `/api/handles/${encodeURIComponent(handle)}`)

async function renameAccount(handle: string) {
  me.value = (await api<{ user: Me }>('PATCH', '/api/me/handle', { json: { handle } })).user
}

function clearLocalData() {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
    for (const key of keys) if (key?.startsWith('ts:') && !DEVICE_KEYS.has(key)) localStorage.removeItem(key)
  } catch {
    /* ignore */
  }
}

/** 注销：服务端删除账号后清空本地数据，回到首页 */
async function deleteAccount(handle: string, phrase: string) {
  await api('DELETE', '/api/me', { json: { handle, phrase } })
  clearLocalData()
  location.hash = '#/'
  location.reload()
}

async function logout() {
  await api('POST', '/api/auth/logout').catch(() => {})
  me.value = null
  xpToday.value = []
}

// ---------- 经验 ----------
const xpToday = ref<XpKind[]>([])

function applyXp(s: XpStatus) {
  if (me.value) me.value = { ...me.value, xp: s.xp }
  xpToday.value = s.today
}
const xpCall = (method: 'GET' | 'POST', path: string, json?: unknown) =>
  api<XpStatus>(method, path, json === undefined ? undefined : { json }).then(applyXp, () => {})

const loadXp = () => xpCall('GET', '/api/me/xp')

/** 当天已获得某类经验时不再上报 */
function earn(kind: 'read' | 'comment', projectId: number) {
  if (!me.value || xpToday.value.includes(kind)) return
  void (kind === 'read' ? xpCall('POST', '/api/me/xp/read', { projectId }) : loadXp())
}

/** 页面可见时累计停留时间：开始时上报一次，满 5 分钟后再上报，由服务端核对间隔 */
let tracking = false
function trackPresence() {
  if (tracking) return
  tracking = true
  const NEED = DWELL_MS + 2000
  let started = false
  let acc = 0
  let since = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const pause = () => {
    clearTimeout(timer)
    if (since) acc += Date.now() - since
    since = 0
  }
  const resume = () => {
    pause()
    if (!me.value || document.hidden || xpToday.value.includes('dwell') || acc >= NEED) return
    if (!started) {
      started = true
      void xpCall('POST', '/api/me/xp/presence')
    }
    since = Date.now()
    timer = setTimeout(() => {
      pause()
      void xpCall('POST', '/api/me/xp/presence')
    }, NEED - acc)
  }
  document.addEventListener('visibilitychange', resume)
  watch(
    () => me.value?.handle,
    (handle) => {
      pause()
      started = false
      acc = 0
      if (handle) void loadXp().then(resume)
    },
    { immediate: true },
  )
}

const level = computed(() => levelOf(me.value?.xp ?? 0))

const self = computed(() => (me.value ? toAuthor(me.value) : null))

function authorOf(handle: string): Author {
  const u = cachedUser(handle)
  // 本人资料以 /api/me 为准，关注数来自公开资料
  if (self.value && handle === self.value.handle) return { ...self.value, followers: u?.followers ?? 0, following: u?.following ?? 0 }
  return u ? toAuthor(u) : { handle, name: handle, bio: '', followers: 0, following: 0 }
}

export function useAccount() {
  return {
    me: readonly(me),
    ready: readonly(ready),
    id: computed(() => me.value?.handle ?? ''),
    self,
    /** 当前用户返回本人资料；其他人返回已从服务端取得的资料，尚未取得时只有 handle */
    authorOf,
    refresh,
    level,
    xpToday: readonly(xpToday),
    canSubmit: computed(() => !!me.value && (me.value.admin || level.value >= SUBMIT_MIN_LEVEL)),
    loadXp,
    earn,
    trackPresence,
    saveProfile,
    uploadAvatar,
    removeAvatar,
    saveInterests,
    checkHandle,
    renameAccount,
    deleteAccount,
    logout,
  }
}
