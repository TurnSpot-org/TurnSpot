/** 前后端共用的账号规则（后端以此为准，前端仅用于即时提示） */

export const HANDLE_MAX = 39
export const HANDLE_RE = /^[A-Za-z0-9](?:[A-Za-z0-9_-]*[A-Za-z0-9])?$/

export const LIMITS = {
  name: 48,
  bio: 160,
  location: 64,
  email: 254,
  url: 255,
  readme: 10_000,
  comment: 1000,
} as const

export const MAX_SOCIALS = 4
export const MAX_INTERESTS = 10
export const DELETE_PHRASE = 'delete my account'

/** 现行服务条款与隐私政策的版本（生效日期）；注册时记录用户同意的版本 */
export const TERMS_VERSION = '2026-12-13'

/** 与站点路由、系统功能或演示作者冲突的 ID */
const RESERVED = [
  'about', 'account', 'admin', 'administrator', 'api', 'app', 'auth', 'blog', 'callback', 'dashboard',
  'docs', 'explore', 'help', 'home', 'login', 'logout', 'me', 'new', 'null', 'oauth', 'official',
  'privacy', 'root', 'security', 'settings', 'signin', 'signup', 'staff', 'static', 'status', 'submit',
  'support', 'system', 'terms', 'turnspot', 'undefined', 'uploads', 'user', 'users', 'www',
  'lin_dev', 'kaito_ai', 'mira_writes', 'pixel_nomad', 'ops_zen',
]
const RESERVED_SET = new Set(RESERVED)

export const isReservedHandle = (handle: string) => RESERVED_SET.has(handle.toLowerCase())

export type HandleProblem = 'empty' | 'length' | 'format' | 'reserved'

/** 仅校验格式；是否被占用由服务端判断 */
export function checkHandleFormat(value: string): HandleProblem | null {
  const v = value.trim()
  if (!v) return 'empty'
  if (v.length > HANDLE_MAX) return 'length'
  if (!HANDLE_RE.test(v)) return 'format'
  if (isReservedHandle(v)) return 'reserved'
  return null
}

/** 各等级所需累计经验与同一仓库的投稿冷却月数；LV0 不能投稿 */
export const LEVELS = [
  { xp: 0, cooldownMonths: null },
  { xp: 15, cooldownMonths: 12 },
  { xp: 300, cooldownMonths: 9 },
  { xp: 900, cooldownMonths: 6 },
  { xp: 1350, cooldownMonths: 3 },
  { xp: 1800, cooldownMonths: 2 },
] as const
export const SUBMIT_MIN_LEVEL = 1

/** 早期用户：UID（注册序号）不超过此值的账号开局即获得 LV1 所需经验 */
export const EARLY_UID_MAX = 1500
export const EARLY_XP = LEVELS[1].xp

/** 每类行为每天最多计一次 */
export const XP_REWARDS = { login: 1, dwell: 2, read: 1, comment: 1, project: 3, article: 3 } as const
export type XpKind = keyof typeof XP_REWARDS
export const XP_DAILY_KINDS: readonly XpKind[] = ['login', 'dwell', 'read', 'comment']
export const DWELL_MS = 5 * 60_000
export const READ_MS = 10_000

export function levelOf(xp: number): number {
  let lv = 0
  while (lv + 1 < LEVELS.length && xp >= LEVELS[lv + 1].xp) lv++
  return lv
}

/** 经验按北京时间（UTC+8）的自然日计算 */
export const xpDay = (t: number) => new Date(t + 8 * 3600_000).toISOString().slice(0, 10)

/** 某仓库上次过审后，按投稿人当前等级计算的可再次投稿时间（UTC 按月累加） */
export function cooldownUntil(approvedAt: number, level: number): number {
  const months = LEVELS[Math.min(level, LEVELS.length - 1)].cooldownMonths ?? LEVELS[1].cooldownMonths
  const d = new Date(approvedAt)
  d.setUTCMonth(d.getUTCMonth() + months)
  return d.getTime()
}

/** 投稿字段上限 */
export const SUBMIT_LIMITS = {
  title: 60,
  description: 200,
  body: 60_000,
  tags: 4,
  reviewNote: 500,
} as const
/** 投稿图片单张上限（MB） */
export const IMAGE_MAX_MB = 10

export const EMAIL_RE =/^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** 服务端返回的错误码 */
export type ApiErrorCode =
  | 'invalid' | 'unauthorized' | 'forbidden' | 'not_found' | 'rate_limited' | 'too_large' | 'unsupported_media'
  | 'handle_taken' | 'handle_invalid' | 'handle_same' | 'already_signed_in' | 'confirm_mismatch' | 'internal'
  | 'level_required' | 'repo_not_found' | 'repo_owner' | 'repo_org_member' | 'repo_pending' | 'repo_cooldown' | 'github_unavailable' | 'conflict'
