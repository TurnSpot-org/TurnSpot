import DOMPurify from 'dompurify'
import { parseSrcset, serializeSrcset } from '../../shared/srcset'

export interface SanitizeOptions {
  /** 编辑器预览：放行 `local:img-xxx` 图片地址，随后由 resolveLocalImages 换成 blob: */
  allowLocal?: boolean
  /** iframe：正常嵌入，或只显示为链接（审核后台不加载第三方页面） */
  embeds?: 'iframe' | 'link'
}

const ALLOWED_TAGS = [
  'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'code', 'kbd', 'samp',
  'sub', 'sup', 'b', 'strong', 'i', 'em', 'u', 's', 'del', 'ins', 'mark', 'small', 'abbr',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'details', 'summary', 'div', 'span', 'a', 'img', 'picture', 'source', 'iframe',
]

/** id / class 进入白名单后在钩子里再按值过滤；style、on*、name 等一律不放行 */
const ALLOWED_ATTR = [
  'href', 'src', 'srcset', 'alt', 'title', 'width', 'height', 'align', 'colspan', 'rowspan',
  'open', 'media', 'start', 'id', 'class',
]

/** 交给钩子逐项校验，这里只额外放行 local: 让它能走到钩子 */
const ALLOWED_URI_REGEXP = /^(?:(?:https?|mailto|local):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i

/** 标题锚点由 renderMarkdown 生成，统一带 md- 前缀（防 DOM clobbering） */
const ID_RE = /^md-[\p{L}\p{N}_-]+$/u
const CLASS_RE = /^(?:md-table|md-embed|language-[\w+#.-]+)$/
const LOCAL_RE = /^local:img-[a-z0-9]+$/
const DATA_IMAGE_RE = /^data:image\/(?:png|gif|jpe?g|webp|avif|svg\+xml)[;,]/i
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i

/** 浏览器解析 URL 时会忽略其中的制表符、换行和首尾控制字符，校验前同样去掉 */
const clean = (url: string) => url.replace(/[\u0000-\u0020\u007f]/g, '')

function linkOk(raw: string) {
  const url = clean(raw)
  return !HAS_SCHEME.test(url) || /^(?:https?|mailto):/i.test(url)
}

function imageOk(raw: string, allowLocal: boolean) {
  const url = clean(raw)
  if (!HAS_SCHEME.test(url)) return true
  if (/^https?:/i.test(url) || DATA_IMAGE_RE.test(url)) return true
  return allowLocal && LOCAL_RE.test(url)
}

/**
 * 嵌入源白名单：hostname 完全相等，再按路径 / 参数限制。
 * 不含 StackBlitz：其 WebContainer 项目要求嵌入页开启 COOP/COEP 跨源隔离，
 * 开启后会挡住 GitHub 头像、README 图片和其他嵌入，因此只能以普通链接分享。
 */
const EMBEDS: Record<string, (u: URL) => boolean> = {
  'player.bilibili.com': (u) => u.pathname === '/player.html',
  'www.youtube.com': (u) => u.pathname.startsWith('/embed/'),
  'www.youtube-nocookie.com': (u) => u.pathname.startsWith('/embed/'),
  'codesandbox.io': (u) => u.pathname.startsWith('/embed/'),
}

/** 合法的嵌入地址返回规范化后的 URL，否则 null */
export function embedUrl(raw: string): string | null {
  let u: URL
  try {
    u = new URL(raw.trim())
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null
  const check = Object.hasOwn(EMBEDS, u.hostname) ? EMBEDS[u.hostname] : null
  return check?.(u) ? u.href : null
}

const purify = DOMPurify()
let current: Required<SanitizeOptions> = { allowLocal: false, embeds: 'iframe' }

purify.addHook('afterSanitizeAttributes', (node) => {
  if (!(node instanceof Element)) return
  const id = node.getAttribute('id')
  if (id !== null && !ID_RE.test(id)) node.removeAttribute('id')
  const cls = node.getAttribute('class')
  if (cls !== null) {
    const kept = cls.split(/\s+/).filter((c) => CLASS_RE.test(c))
    if (kept.length) node.setAttribute('class', kept.join(' '))
    else node.removeAttribute('class')
  }

  switch (node.tagName) {
    case 'A': {
      const href = node.getAttribute('href')
      if (href !== null && !linkOk(href)) node.removeAttribute('href')
      node.setAttribute('rel', 'noopener noreferrer nofollow')
      if (/^(?:https?:)?\/\//i.test(node.getAttribute('href') ?? '')) node.setAttribute('target', '_blank')
      else node.removeAttribute('target')
      break
    }
    case 'IMG':
    case 'SOURCE': {
      const src = node.getAttribute('src')
      if (src !== null && !imageOk(src, current.allowLocal)) node.removeAttribute('src')
      const srcset = node.getAttribute('srcset')
      if (srcset !== null) {
        // DOMPurify 只校验属性值开头，srcset 需逐项检查
        const kept = parseSrcset(srcset).filter((c) => imageOk(c.url, false))
        if (kept.length) node.setAttribute('srcset', serializeSrcset(kept))
        else node.removeAttribute('srcset')
      }
      if (node.tagName === 'IMG') {
        node.setAttribute('loading', 'lazy')
        node.setAttribute('decoding', 'async')
        node.setAttribute('referrerpolicy', 'no-referrer')
      }
      break
    }
  }
})

/** 白名单内的 iframe 重建为只带受控属性的新元素；其余移除 */
function processEmbeds(root: DocumentFragment) {
  const doc = root.ownerDocument
  for (const frame of root.querySelectorAll('iframe')) {
    const url = embedUrl(frame.getAttribute('src') ?? '')
    if (!url) {
      frame.remove()
      continue
    }
    const host = new URL(url).hostname
    if (current.embeds === 'link') {
      const a = doc.createElement('a')
      a.href = url
      a.textContent = url
      a.target = '_blank'
      a.rel = 'noopener noreferrer nofollow'
      frame.replaceWith(a)
      continue
    }
    const iframe = doc.createElement('iframe')
    iframe.src = url
    iframe.title = host
    iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation allow-popups')
    iframe.setAttribute('allow', 'fullscreen; picture-in-picture')
    iframe.setAttribute('allowfullscreen', '')
    iframe.setAttribute('loading', 'lazy')
    // YouTube 等嵌入需要 Referer；只发送站点域名
    iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin')
    // span（display: block）可放在段落内，避免解析时拆开 <p>
    const wrap = doc.createElement('span')
    wrap.className = 'md-embed'
    wrap.append(iframe)
    frame.replaceWith(wrap)
  }
}

/** 清洗 Markdown 渲染出的 HTML，输出可直接用于 v-html */
export function sanitizeHtml(html: string, opts: SanitizeOptions = {}): string {
  current = { allowLocal: !!opts.allowLocal, embeds: opts.embeds ?? 'iframe' }
  const frag = purify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOWED_URI_REGEXP,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  })
  if (!frag) return ''
  processEmbeds(frag)
  const box = frag.ownerDocument.createElement('div')
  box.append(frag)
  return box.innerHTML
}
