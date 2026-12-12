import { computed, ref, watch } from 'vue'
import { api } from '../utils/api'
import { useAccount } from './useAccount'
import { useProjects } from './useProjects'
import { loginHref } from './useRoute'
import type { Project } from '../types'

/**
 * 站内收藏：所有项目与文章通用，状态保存在服务端。
 * 与 GitHub 上的 Star 无关；想在 GitHub 上 Star 可通过 Visit 打开仓库。
 */

// 旧版把 Star 存在本地，现已改由服务端保存
try {
  localStorage.removeItem('ts:starred')
} catch {
  // 存储不可用时忽略
}

const favorited = ref(new Set<number>())
/** 操作后的最新计数，覆盖列表中的值 */
const counts = ref(new Map<number, number>())
const busy = ref(new Set<number>())

const { me } = useAccount()
const { projects } = useProjects()

async function load() {
  if (!me.value) {
    favorited.value = new Set()
    return
  }
  try {
    const r = await api<{ ids: number[] }>('GET', '/api/me/favorites')
    favorited.value = new Set(r.ids)
  } catch {
    // 保留现有状态
  }
}
watch(() => me.value?.uid, load, { immediate: true })

function apply(id: number, on: boolean, n: number) {
  const next = new Set(favorited.value)
  if (on) next.add(id)
  else next.delete(id)
  favorited.value = next
  counts.value = new Map(counts.value).set(id, n)
  const p = projects.value.find((x) => x.id === id)
  if (p) p.favorites = n
}

const favoritesOf = (p: Pick<Project, 'id' | 'favorites'>) => counts.value.get(p.id) ?? p.favorites

/** 切换收藏；未登录去登录。失败时恢复原状态并抛出 ApiError */
async function toggleFavorite(p: Pick<Project, 'id' | 'favorites'>): Promise<void> {
  if (!me.value) {
    location.hash = loginHref(location.hash)
    return
  }
  if (busy.value.has(p.id)) return
  const on = !favorited.value.has(p.id)
  const before = favoritesOf(p)
  busy.value = new Set(busy.value).add(p.id)
  apply(p.id, on, Math.max(0, before + (on ? 1 : -1)))
  try {
    const r = await api<{ favorited: boolean; favorites: number }>(on ? 'PUT' : 'DELETE', `/api/projects/${p.id}/favorite`)
    apply(p.id, r.favorited, r.favorites)
  } catch (e) {
    apply(p.id, !on, before)
    throw e
  } finally {
    const next = new Set(busy.value)
    next.delete(p.id)
    busy.value = next
  }
}

export function useFavorites() {
  return {
    /** 当前用户收藏的全部 ID（无顺序） */
    favoritedIds: computed(() => [...favorited.value]),
    isFavorited: (id: number) => favorited.value.has(id),
    isBusy: (id: number) => busy.value.has(id),
    favoritesOf,
    toggleFavorite,
  }
}
