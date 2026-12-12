import { computed, ref, watch } from 'vue'
import { api } from '../utils/api'
import type { InboxItem } from '../types'
import { useAccount } from './useAccount'

/** 收件箱（服务端保存，最多返回最近 50 条） */
type Inbox = { unread: number; items: InboxItem[] }

const items = ref<InboxItem[]>([])
const unread = ref(0)
let seq = 0
const POLL_MS = 2 * 60_000

try {
  localStorage.removeItem('ts:inbox') // 旧版纯前端数据
} catch {
  /* 隐私模式等 */
}

function apply(r: Inbox) {
  items.value = r.items
  unread.value = r.unread
}

export async function loadInbox() {
  if (!useAccount().me.value) return
  const my = ++seq
  try {
    const r = await api<Inbox>('GET', '/api/me/notifications')
    if (my === seq) apply(r)
  } catch {
    /* 下次轮询再试 */
  }
}

let timer = 0
function startPolling() {
  if (timer) return
  timer = window.setInterval(() => {
    if (!document.hidden) void loadInbox()
  }, POLL_MS)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void loadInbox()
  })
}

const { me } = useAccount()
watch(
  () => me.value?.handle,
  (handle) => {
    seq++
    items.value = []
    unread.value = 0
    if (handle) {
      void loadInbox()
      startPolling()
    }
  },
  { immediate: true },
)

async function mark(ids?: number[]) {
  const my = ++seq
  apply(await api<Inbox>('POST', '/api/me/notifications/read', { json: ids ? { ids } : {} }).then((r) => (my === seq ? r : { items: items.value, unread: unread.value })))
}

export function useInbox() {
  return {
    items,
    unread: computed(() => unread.value),
    markRead(id: number) {
      const n = items.value.find((x) => x.id === id)
      if (!n || n.read) return
      n.read = true
      unread.value = Math.max(0, unread.value - 1)
      void mark([id]).catch(() => {})
    },
    markAllRead() {
      items.value = items.value.map((n) => ({ ...n, read: true }))
      unread.value = 0
      void mark().catch(() => {})
    },
    remove(id: number) {
      const n = items.value.find((x) => x.id === id)
      items.value = items.value.filter((x) => x.id !== id)
      if (n && !n.read) unread.value = Math.max(0, unread.value - 1)
      void api('DELETE', `/api/me/notifications/${id}`).catch(() => loadInbox())
    },
  }
}
