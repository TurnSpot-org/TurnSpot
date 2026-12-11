import { computed, ref } from 'vue'
import { readStorage, writeStorage } from '../utils/storage'
import type { InboxItem, Submission } from '../types'
import { newHref } from './useRoute'

/** 收件箱（纯前端：保存在 localStorage，最多保留 50 条） */
const KEY = 'ts:inbox'
const MAX = 50
const items = ref<InboxItem[]>(readStorage<InboxItem[]>(KEY, []))
const save = () => writeStorage(KEY, items.value)

export function notifySubmitted(s: Submission) {
  items.value = [
    {
      id: `n-${s.id}`,
      kind: 'submitted' as const,
      submissionId: s.id,
      submissionKind: s.kind,
      title: s.title,
      href: newHref(s.kind === 'post' ? 'article' : 'project'),
      createdAt: s.createdAt,
      read: false,
    },
    ...items.value,
  ].slice(0, MAX)
  save()
}

/** 投稿撤回后，对应通知一并移除 */
export function dropForSubmission(submissionId: string) {
  items.value = items.value.filter((n) => n.submissionId !== submissionId)
  save()
}

export function useInbox() {
  return {
    items,
    unread: computed(() => items.value.filter((n) => !n.read).length),
    markRead(id: string) {
      items.value = items.value.map((n) => (n.id === id ? { ...n, read: true } : n))
      save()
    },
    markAllRead() {
      items.value = items.value.map((n) => ({ ...n, read: true }))
      save()
    },
    remove(id: string) {
      items.value = items.value.filter((n) => n.id !== id)
      save()
    },
  }
}
