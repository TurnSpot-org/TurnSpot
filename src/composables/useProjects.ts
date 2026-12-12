import { ref } from 'vue'
import { api } from '../utils/api'
import { languageColor } from '../utils/github'
import type { CoverKind, Project, ProjectDetail, SubmissionKind } from '../types'

type Raw = Omit<Project, 'language' | 'coverImage' | 'cover'> & { language: string; cover: string; coverImage: string | null }

const COVERS = new Set<CoverKind>(['editor', 'schema', 'slots', 'rogue', 'heartbeat', 'og'])

function toProject<T extends Raw>(r: T): Omit<T, 'language' | 'cover' | 'coverImage'> & Pick<Project, 'language' | 'cover' | 'coverImage'> {
  return {
    ...r,
    language: { name: r.language, color: languageColor(r.language || null) },
    cover: COVERS.has(r.cover as CoverKind) ? (r.cover as CoverKind) : 'og',
    coverImage: r.coverImage ?? undefined,
  }
}

/** 已发布的项目与文章：整站共用一份列表，首页筛选、搜索、个人主页都基于它 */
const list = ref<Project[]>([])
const status = ref<'loading' | 'ready' | 'error'>('loading')
let pending: Promise<void> | null = null

export function loadProjects(): Promise<void> {
  pending ??= api<{ projects: Raw[] }>('GET', '/api/projects')
    .then((r) => {
      list.value = r.projects.map(toProject)
      status.value = 'ready'
    })
    .catch(() => {
      if (status.value !== 'ready') status.value = 'error'
    })
    .finally(() => (pending = null))
  return pending
}
void loadProjects()

export async function fetchProject(id: number): Promise<ProjectDetail | null> {
  try {
    const r = await api<{ project: Raw & { body: string } }>('GET', `/api/projects/${id}`)
    return toProject(r.project)
  } catch (e) {
    if ((e as { status?: number }).status === 404) return null
    throw e
  }
}

/** 记一次浏览，返回最新浏览量 */
export async function recordView(id: number): Promise<number | null> {
  try {
    const { views } = await api<{ views: number }>('POST', `/api/projects/${id}/view`)
    const p = list.value.find((x) => x.id === id)
    if (p) p.views = views
    return views
  } catch {
    return null
  }
}

export const isArticle = (p: { kind: SubmissionKind }) => p.kind === 'post'

export function useProjects() {
  return {
    projects: list,
    status,
    reload: loadProjects,
    findProject: (id: number) => list.value.find((p) => p.id === id),
  }
}
