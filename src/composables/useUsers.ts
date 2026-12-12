import { ref } from 'vue'
import { api } from '../utils/api'
import type { PublicUser } from './useAccount'

/** 已从服务端取得的公开资料，按小写 handle 缓存（头像、昵称等在各处复用） */
const cache = ref(new Map<string, PublicUser>())
const inflight = new Map<string, Promise<PublicUser | null>>()

export const cachedUser = (handle: string) => cache.value.get(handle.toLowerCase())

/** 读取公开资料；不存在时为 null。并发请求合并为一次；`fresh` 时忽略缓存（如需最新的关注数） */
export function loadUser(handle: string, fresh = false): Promise<PublicUser | null> {
  const key = handle.toLowerCase()
  const hit = cache.value.get(key)
  if (hit && !fresh) return Promise.resolve(hit)
  let p = inflight.get(key)
  if (!p) {
    p = api<{ user: PublicUser }>('GET', `/api/users/${encodeURIComponent(handle)}`)
      .then((r) => {
        cache.value = new Map(cache.value).set(key, r.user)
        return r.user
      })
      .catch(() => null)
      .finally(() => inflight.delete(key))
    inflight.set(key, p)
  }
  return p
}

/** 关注 / 取消关注后同步缓存中的关注者人数 */
export function setCachedFollowers(handle: string, n: number) {
  const key = handle.toLowerCase()
  const u = cache.value.get(key)
  if (u) cache.value = new Map(cache.value).set(key, { ...u, followers: n })
}

/** 本人关注人数变化后同步缓存 */
export function bumpCachedFollowing(handle: string, delta: number) {
  const key = handle.toLowerCase()
  const u = cache.value.get(key)
  if (u) cache.value = new Map(cache.value).set(key, { ...u, following: Math.max(0, (u.following ?? 0) + delta) })
}
