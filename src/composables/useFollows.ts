import { readonly, ref, watch } from 'vue'
import { api } from '../utils/api'
import { useAccount } from './useAccount'
import { bumpCachedFollowing, setCachedFollowers } from './useUsers'
import { loginHref } from './useRoute'

/** 关注：保存在服务端，关注者人数与列表对所有人可见 */

// 旧版把关注存在本地，现已改由服务端保存
try {
  localStorage.removeItem('ts:following')
} catch {
  // 存储不可用时忽略
}

/** 当前用户关注的人（小写 handle） */
const following = ref(new Set<string>())
const busy = ref(new Set<string>())
/** 每次关注 / 取消关注后递增，供关注列表刷新 */
const version = ref(0)

const { me } = useAccount()

async function load() {
  if (!me.value) {
    following.value = new Set()
    return
  }
  try {
    const r = await api<{ handles: string[] }>('GET', '/api/me/following')
    following.value = new Set(r.handles.map((h) => h.toLowerCase()))
  } catch {
    // 保留现有状态
  }
}
watch(() => me.value?.uid, load, { immediate: true })

function apply(key: string, on: boolean) {
  const next = new Set(following.value)
  if (on) next.add(key)
  else next.delete(key)
  following.value = next
}

/** 切换关注；未登录去登录。失败时恢复原状态并抛出 ApiError */
async function toggleFollow(handle: string): Promise<void> {
  if (!me.value) {
    location.hash = loginHref(location.hash)
    return
  }
  const key = handle.toLowerCase()
  if (busy.value.has(key) || key === me.value.handle.toLowerCase()) return
  const on = !following.value.has(key)
  busy.value = new Set(busy.value).add(key)
  apply(key, on)
  try {
    const r = await api<{ following: boolean; followers: number }>(on ? 'PUT' : 'DELETE', `/api/users/${encodeURIComponent(handle)}/follow`)
    apply(key, r.following)
    setCachedFollowers(handle, r.followers)
    bumpCachedFollowing(me.value.handle, on ? 1 : -1)
    version.value++
  } catch (e) {
    apply(key, !on)
    throw e
  } finally {
    const next = new Set(busy.value)
    next.delete(key)
    busy.value = next
  }
}

export function useFollows() {
  return {
    /** 正在关注的人数 */
    followingCount: () => following.value.size,
    isFollowing: (handle: string) => following.value.has(handle.toLowerCase()),
    isFollowBusy: (handle: string) => busy.value.has(handle.toLowerCase()),
    version: readonly(version),
    toggleFollow,
  }
}
