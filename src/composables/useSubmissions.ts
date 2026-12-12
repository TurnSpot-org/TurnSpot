import { ref, watch } from 'vue'
import { api } from '../utils/api'
import type { Submission, SubmissionInput } from '../types'
import { localImageUrl } from './useLocalImages'
import { useAccount } from './useAccount'
import { loadInbox } from './useInbox'

/** 我的投稿（服务端保存） */
const list = ref<Submission[]>([])
const loaded = ref(false)
let seq = 0

// 旧版纯前端演示留下的本地数据
try {
  localStorage.removeItem('ts:submissions')
} catch {
  /* 隐私模式等 */
}

async function load() {
  const my = ++seq
  try {
    const r = await api<{ submissions: Submission[] }>('GET', '/api/submissions')
    if (my === seq) list.value = r.submissions
  } finally {
    if (my === seq) loaded.value = true
  }
}

const { me } = useAccount()
watch(
  () => me.value?.handle,
  (handle) => {
    seq++
    list.value = []
    loaded.value = false
    if (handle) void load().catch(() => {})
  },
  { immediate: true },
)

/** 本地图片在刷新后无法恢复，需要重新插入 */
export class LocalImageLost extends Error {}

async function uploadImage(blobUrl: string): Promise<string> {
  const blob = await fetch(blobUrl).then((r) => r.blob())
  const form = new FormData()
  form.append('file', blob, 'image')
  return (await api<{ url: string }>('POST', '/api/me/images', { form })).url
}

/** 把封面与正文中的本地图片上传，换成站内地址 */
async function uploadLocal<T extends SubmissionInput>(input: T): Promise<T> {
  const out = { ...input }
  if (out.cover.startsWith('blob:')) out.cover = await uploadImage(out.cover)
  if ('body' in out) {
    const ids = [...new Set([...out.body.matchAll(/\]\(local:(img-[a-z0-9]+)\)/g)].map((m) => m[1]))]
    const urls = new Map<string, string>()
    for (const id of ids) {
      const blob = localImageUrl(id)
      if (!blob) throw new LocalImageLost(id)
      urls.set(id, await uploadImage(blob))
    }
    out.body = out.body.replace(/\]\(local:(img-[a-z0-9]+)\)/g, (_, id: string) => `](${urls.get(id)})`)
  }
  return out
}

export function useSubmissions() {
  return {
    submissions: list,
    loaded,
    reload: load,
    /** 上传本地图片后提交；失败时抛出 ApiError / LocalImageLost */
    async add(input: SubmissionInput): Promise<Submission> {
      const payload = await uploadLocal(input)
      const { submission } = await api<{ submission: Submission }>('POST', '/api/submissions', { json: payload })
      list.value = [submission, ...list.value]
      void loadInbox()
      return submission
    },
    async remove(id: number) {
      await api('DELETE', `/api/submissions/${id}`)
      list.value = list.value.filter((s) => s.id !== id)
      void loadInbox()
    },
    /** 同一仓库已有待审投稿 */
    hasPendingRepo(owner: string, name: string) {
      const key = `${owner}/${name}`.toLowerCase()
      return list.value.some((s) => s.status === 'pending' && s.owner && `${s.owner}/${s.name}`.toLowerCase() === key)
    },
  }
}
