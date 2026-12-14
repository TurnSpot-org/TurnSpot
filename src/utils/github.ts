import { ApiError, api } from './api'

/**
 * 优先由浏览器直连 GitHub 公开 REST API（未认证，每 IP 每小时 60 次）；
 * 被限流或连不上时（常见于共享出口 IP 的 VPN）改走后端 /api/github（应用凭据，额度与 IP 无关）。
 * 结果在 sessionStorage 中缓存 10 分钟，避免重复输入消耗配额。
 */

export interface RepoRef {
  owner: string
  repo: string
}

export interface RepoInfo {
  owner: string
  ownerType: 'User' | 'Organization'
  ownerAvatar: string
  name: string
  fullName: string
  url: string
  description: string
  language: string | null
  stars: number
  forks: number
  topics: string[]
  archived: boolean
  fork: boolean
}

export type RepoError =
  | { code: 'format' }
  | { code: 'not-found' }
  | { code: 'rate-limit'; resetAt: Date | null }
  | { code: 'network' }

const SEGMENT = /^[A-Za-z0-9_.-]+$/

/**
 * 解析仓库链接。允许省略协议、`www.`、结尾 `/` 与 `.git`，以及 `/tree/main` 之类的子路径；
 * 统一规范化为 `https://github.com/owner/repo`。
 */
export function parseRepoUrl(input: string): RepoRef | null {
  let raw = input.trim()
  if (!raw) return null
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (!/^(www\.)?github\.com$/i.test(url.hostname)) return null
  const [owner, repoRaw] = url.pathname.split('/').filter(Boolean)
  const repo = repoRaw?.replace(/\.git$/i, '')
  if (!owner || !repo || !SEGMENT.test(owner) || !SEGMENT.test(repo) || repo === '.' || repo === '..') return null
  return { owner, repo }
}

export const repoUrl = (r: RepoRef) => `https://github.com/${r.owner}/${r.repo}`

/** GitHub 为每个仓库生成的 OpenGraph 封面图 */
export const openGraphImage = (r: RepoRef) => `https://opengraph.githubassets.com/1/${r.owner}/${r.repo}`

const CACHE_TTL = 10 * 60_000
const cacheKey = (r: RepoRef) => `ts:gh:${r.owner}/${r.repo}`.toLowerCase()

function readCache(r: RepoRef): RepoInfo | null {
  try {
    const hit = JSON.parse(sessionStorage.getItem(cacheKey(r)) ?? 'null') as { at: number; data: RepoInfo } | null
    return hit && Date.now() - hit.at < CACHE_TTL ? hit.data : null
  } catch {
    return null
  }
}

function writeCache(r: RepoRef, data: RepoInfo) {
  try {
    sessionStorage.setItem(cacheKey(r), JSON.stringify({ at: Date.now(), data }))
  } catch {
    /* ignore */
  }
}

interface ApiRepo {
  name: string
  full_name: string
  html_url: string
  description: string | null
  language: string | null
  stargazers_count: number
  forks_count: number
  topics?: string[]
  archived: boolean
  fork: boolean
  owner: { login: string; type: string; avatar_url: string }
}

/** 直连被限流后，到重置时间前不再直连，直接走后端 */
const LIMITED_KEY = 'ts:gh:limited-until'

function directLimited(): boolean {
  try {
    return Date.now() < Number(sessionStorage.getItem(LIMITED_KEY) ?? 0)
  } catch {
    return false
  }
}

function markDirectLimited(resetAt: Date | null) {
  try {
    sessionStorage.setItem(LIMITED_KEY, String(resetAt?.getTime() ?? Date.now() + 10 * 60_000))
  } catch {
    /* ignore */
  }
}

export async function fetchRepo(ref: RepoRef, signal?: AbortSignal): Promise<RepoInfo | RepoError> {
  const cached = readCache(ref)
  if (cached) return cached

  const direct = directLimited() ? null : await fetchDirect(ref, signal)
  if (direct && !isRepoError(direct)) {
    writeCache(ref, direct)
    return direct
  }
  if (direct?.code === 'rate-limit') markDirectLimited(direct.resetAt)
  if (direct && direct.code !== 'rate-limit' && direct.code !== 'network') return direct

  const viaServer = await fetchViaServer(ref)
  signal?.throwIfAborted()
  if (!isRepoError(viaServer)) writeCache(ref, viaServer)
  // 后端不可用（如未登录）时，保留直连的错误原因
  else if (viaServer.code === 'network' && direct) return direct
  return viaServer
}

async function fetchViaServer(ref: RepoRef): Promise<RepoInfo | RepoError> {
  try {
    const { repo } = await api<{ repo: RepoInfo }>('GET', `/api/github/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`)
    return repo
  } catch (e) {
    if (e instanceof ApiError && e.code === 'repo_not_found') return { code: 'not-found' }
    if (e instanceof ApiError && e.code === 'rate_limited') return { code: 'rate-limit', resetAt: null }
    return { code: 'network' }
  }
}

async function fetchDirect(ref: RepoRef, signal?: AbortSignal): Promise<RepoInfo | RepoError> {
  let res: Response
  try {
    res = await fetch(`https://api.github.com/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal,
    })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    return { code: 'network' }
  }

  if (res.status === 404) return { code: 'not-found' }
  if (res.status === 429 || (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0')) {
    const reset = Number(res.headers.get('x-ratelimit-reset'))
    return { code: 'rate-limit', resetAt: reset ? new Date(reset * 1000) : null }
  }
  if (!res.ok) return { code: 'network' }

  const d = (await res.json()) as ApiRepo
  const info: RepoInfo = {
    owner: d.owner.login,
    ownerType: d.owner.type === 'Organization' ? 'Organization' : 'User',
    ownerAvatar: d.owner.avatar_url,
    name: d.name,
    fullName: d.full_name,
    url: d.html_url,
    description: d.description?.trim() ?? '',
    language: d.language,
    stars: d.stargazers_count,
    forks: d.forks_count,
    topics: d.topics ?? [],
    archived: d.archived,
    fork: d.fork,
  }
  return info
}

export const isRepoError = (r: RepoInfo | RepoError): r is RepoError => 'code' in r

/** 常见语言的 GitHub Linguist 颜色 */
const LANG_COLORS: Record<string, string> = {
  TypeScript: '#3178c6', JavaScript: '#f1e05a', Rust: '#dea584', Go: '#00add8', Python: '#3572a5',
  Java: '#b07219', Kotlin: '#a97bff', Swift: '#f05138', C: '#555555', 'C++': '#f34b7d', 'C#': '#178600',
  Vue: '#41b883', Svelte: '#ff3e00', HTML: '#e34c26', CSS: '#563d7c', SCSS: '#c6538c', Shell: '#89e051',
  Ruby: '#701516', PHP: '#4f5d95', Dart: '#00b4ab', Lua: '#000080', Zig: '#ec915c', Elixir: '#6e4a7e',
  Haskell: '#5e5086', Scala: '#c22d40', Nix: '#7e7eff', Markdown: '#083fa1', 'Jupyter Notebook': '#da5b0b',
}
export const languageColor = (name: string | null) => (name && LANG_COLORS[name]) || '#8b949e'
