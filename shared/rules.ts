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
export const TERMS_VERSION = '2026-12-10'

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

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** 服务端返回的错误码 */
export type ApiErrorCode =
  | 'invalid' | 'unauthorized' | 'forbidden' | 'not_found' | 'rate_limited' | 'too_large' | 'unsupported_media'
  | 'handle_taken' | 'handle_invalid' | 'handle_same' | 'already_signed_in' | 'confirm_mismatch' | 'internal'
