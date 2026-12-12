import { computed, ref } from 'vue'

/**
 * 极简 hash 路由：`#/` 首页，`#/p/:id` 详情页，`#/new/project|article` 新建，`#/u/:handle[/tab]` 个人主页，
 * `#/settings/:section` 设置，`#/login`、`#/signup[/interests]` 登录注册，`#/admin[/submissions|posts|schedule|users|comments]` 后台（submissions 为项目审核）；`?` 之后为查询参数。
 * 无需引入路由库，且兼容 base: './' 的静态部署
 */
export type NewKind = 'project' | 'article'
/** followers / following 不是顶栏标签，由侧栏计数进入（同 GitHub） */
export type ProfileTab = 'overview' | 'projects' | 'articles' | 'favorites' | 'followers' | 'following'
export type SettingsSection = 'profile' | 'account' | 'level'
export type SignupStep = 'form' | 'interests'
/** 隐私政策 / 服务条款 */
export type LegalDoc = 'privacy' | 'terms'
export type AdminSection = 'overview' | 'submissions' | 'posts' | 'schedule' | 'users' | 'comments'
export type Route =
  | { name: 'home' }
  | { name: 'project'; id: number }
  | { name: 'new'; kind: NewKind }
  | { name: 'user'; handle: string; tab: ProfileTab }
  | { name: 'settings'; section: SettingsSection }
  | { name: 'login' }
  | { name: 'signup'; step: SignupStep }
  | { name: 'legal'; doc: LegalDoc }
  | { name: 'admin'; section: AdminSection }

function parse(path: string): Route {
  // `#/submit` 为旧地址，保留兼容
  if (/^#\/submit\/?$/.test(path)) return { name: 'new', kind: 'project' }
  const n = /^#\/new\/(project|article)\/?$/.exec(path)
  if (n) return { name: 'new', kind: n[1] as NewKind }
  if (/^#\/login\/?$/.test(path)) return { name: 'login' }
  const lg = /^#\/(privacy|terms)\/?$/.exec(path)
  if (lg) return { name: 'legal', doc: lg[1] as LegalDoc }
  const ad = /^#\/admin(?:\/(submissions|posts|schedule|users|comments))?\/?$/.exec(path)
  if (ad) return { name: 'admin', section: (ad[1] as AdminSection | undefined) ?? 'overview' }
  const su = /^#\/signup(?:\/(interests))?\/?$/.exec(path)
  if (su) return { name: 'signup', step: su[1] ? 'interests' : 'form' }
  const st = /^#\/settings(?:\/(profile|account|level))?\/?$/.exec(path)
  if (st) return { name: 'settings', section: (st[1] as SettingsSection | undefined) ?? 'profile' }
  const u = /^#\/u\/([\w.-]+)(?:\/(projects|articles|favorites|followers|following))?\/?$/.exec(path)
  if (u) return { name: 'user', handle: u[1], tab: (u[2] as ProfileTab | undefined) ?? 'overview' }
  const m = /^#\/p\/(\d+)\/?$/.exec(path)
  return m ? { name: 'project', id: Number(m[1]) } : { name: 'home' }
}

const hash = ref(location.hash)
window.addEventListener('hashchange', () => (hash.value = location.hash))
// 由应用自行管理滚动位置（返回首页时恢复列表位置）
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'

const split = computed(() => {
  const i = hash.value.indexOf('?')
  return i < 0 ? { path: hash.value, query: '' } : { path: hash.value.slice(0, i), query: hash.value.slice(i + 1) }
})
const route = computed(() => parse(split.value.path))
const query = computed(() => new URLSearchParams(split.value.query))

export const projectHref = (id: number) => `#/p/${id}`
/** 过审通知：打开项目页并自动展开 README 徽章面板（一次性参数，打开后即从地址栏移除） */
export const projectBadgeHref = (id: number) => `#/p/${id}?badge`
export const HOME_HREF = '#/'
export const newHref = (kind: NewKind) => `#/new/${kind}`
export const MY_SUBMISSIONS_HREF = '#/new/project?section=mine'
export const userHref = (handle: string, tab: ProfileTab = 'overview') =>
  tab === 'overview' ? `#/u/${handle}` : `#/u/${handle}/${tab}`
export const settingsHref = (section: SettingsSection = 'profile') => `#/settings/${section}`
/** 登录后跳回 `next`（站内 hash 地址） */
export const loginHref = (next?: string) => (next && next !== '#/' ? `#/login?next=${encodeURIComponent(next)}` : '#/login')
export const SIGNUP_HREF = '#/signup'
export const legalHref = (doc: LegalDoc) => `#/${doc}`
export const adminHref = (section: AdminSection = 'overview', query?: Record<string, string>) => {
  const q = new URLSearchParams(Object.entries(query ?? {}).filter(([, v]) => v)).toString()
  return `#/admin${section === 'overview' ? '' : `/${section}`}${q ? `?${q}` : ''}`
}

/** 只接受站内 hash 地址，避免被构造成跳转到站外 */
export const safeNext = (next: string | null | undefined) => (next && /^#\/[^#\s]*$/.test(next) && !next.startsWith('#//') ? next : '#/')

export function useRoute() {
  return {
    route,
    query,
    /** 不含查询参数的当前地址 */
    path: computed(() => split.value.path || '#/'),
    navigate: (to: string) => {
      if (location.hash !== to) location.hash = to
    },
    /** 替换当前历史记录（用于清除一次性的提示参数） */
    replace: (to: string) => {
      history.replaceState(history.state, '', to)
      hash.value = location.hash
    },
  }
}
