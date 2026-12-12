import type { Project } from '../types'

/**
 * 解析 GitHub 风格的搜索语法：
 *   tag:AI   author:@lin   stars:>500   stars:<100   lang:rust   其余为全文关键词
 */
export interface ParsedQuery {
  terms: string[]
  tags: string[]
  authors: string[]
  langs: string[]
  minStars?: number
  maxStars?: number
}

export function parseQuery(raw: string): ParsedQuery {
  const parsed: ParsedQuery = { terms: [], tags: [], authors: [], langs: [] }
  for (const token of raw.trim().toLowerCase().split(/\s+/).filter(Boolean)) {
    const [key, ...rest] = token.split(':')
    const value = rest.join(':')
    if (rest.length && value) {
      if (key === 'tag') { parsed.tags.push(value); continue }
      if (key === 'author' || key === 'user') { parsed.authors.push(value.replace(/^@/, '')); continue }
      if (key === 'lang' || key === 'language') { parsed.langs.push(value); continue }
      if (key === 'stars') {
        const m = /^([<>]=?)?(\d+)$/.exec(value)
        if (m) {
          const n = Number(m[2])
          if (m[1]?.startsWith('<')) parsed.maxStars = m[1] === '<' ? n - 1 : n
          else parsed.minStars = m[1] === '>=' || !m[1] ? n : n + 1
          continue
        }
      }
    }
    parsed.terms.push(token)
  }
  return parsed
}

const haystack = (p: Project) =>
  [p.author, p.owner, p.name, p.title, p.outline, p.category, ...p.tags].join(' ').toLowerCase()

export function matchProject(p: Project, q: ParsedQuery): boolean {
  const tagList = [p.category, ...p.tags].map((t) => t.toLowerCase())
  if (!q.tags.every((t) => tagList.some((x) => x.includes(t)))) return false
  if (!q.authors.every((a) => p.author.toLowerCase().includes(a))) return false
  if (!q.langs.every((l) => p.language.name.toLowerCase().includes(l))) return false
  if (q.minStars != null && p.stars < q.minStars) return false
  if (q.maxStars != null && p.stars > q.maxStars) return false
  const text = haystack(p)
  return q.terms.every((t) => text.includes(t))
}

export function filterByQuery(items: Project[], raw: string): Project[] {
  if (!raw.trim()) return items
  const q = parseQuery(raw)
  return items.filter((p) => matchProject(p, q))
}

/** 将文本按关键词切分为片段，供模板安全地渲染 <mark>（不使用 v-html） */
export function highlightParts(text: string, terms: string[]): { text: string; hit: boolean }[] {
  const words = terms.filter(Boolean)
  if (!words.length) return [{ text, hit: false }]
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const re = new RegExp(`(${escaped.join('|')})`, 'gi')
  // split 使用捕获组时，奇数下标即为命中片段
  return text
    .split(re)
    .map((part, i) => ({ text: part, hit: i % 2 === 1 }))
    .filter((p) => p.text)
}
