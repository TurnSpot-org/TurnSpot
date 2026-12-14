import MarkdownIt from 'markdown-it'
import { sanitizeHtml, type SanitizeOptions } from './sanitize'

export interface TocItem {
  id: string
  text: string
  level: number
}

/**
 * html: true —— 允许原始 HTML，但 renderMarkdown 的输出一律经过 sanitizeHtml 白名单清洗
 * （标签 / 属性 / 协议 / iframe 嵌入源），因此可直接用于 v-html。
 * 链接的 target / rel、图片的 loading 等属性也统一在清洗时设置，
 * 原始 HTML 与 Markdown 语法写出的元素结果一致。
 */
const md = new MarkdownIt({ html: true, linkify: true, typographer: false })

// 表格外包一层，窄屏可横向滚动
md.renderer.rules.table_open = () => '<div class="md-table"><table>\n'
md.renderer.rules.table_close = () => '</table></div>\n'

function slugify(text: string): string {
  const s = text.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-')
  // 加前缀，避免与页面已有 id 冲突（DOM clobbering）
  return `md-${s || 'section'}`
}

/** 渲染 Markdown 并清洗，同时为标题生成锚点并收集 h2 / h3 目录 */
export function renderMarkdown(src: string, opts: SanitizeOptions = {}): { html: string; toc: TocItem[] } {
  const env = {}
  const tokens = md.parse(src, env)
  const toc: TocItem[] = []
  const used = new Map<string, number>()

  tokens.forEach((token, i) => {
    // 表格对齐：内联 style 会被清洗掉，改用 align 属性
    if (token.type === 'th_open' || token.type === 'td_open') {
      const align = /^text-align:(left|right|center)$/.exec(String(token.attrGet('style') ?? ''))
      if (token.attrs) token.attrs = token.attrs.filter(([k]) => k !== 'style')
      if (align) token.attrSet('align', align[1])
      return
    }
    if (token.type !== 'heading_open') return
    const text = (tokens[i + 1].children ?? [])
      .filter((c) => c.type === 'text' || c.type === 'code_inline')
      .map((c) => c.content)
      .join('')
      .trim()
    let id = slugify(text)
    const n = used.get(id) ?? 0
    used.set(id, n + 1)
    if (n) id += `-${n}`
    token.attrSet('id', id)
    const level = Number(token.tag.slice(1))
    if (level === 2 || level === 3) toc.push({ id, text, level })
  })

  return { html: sanitizeHtml(md.renderer.render(tokens, md.options, env), opts), toc }
}
