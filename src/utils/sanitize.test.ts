// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { parseSrcset } from '../../shared/srcset'
import { renderMarkdown } from './markdown'
import { embedUrl, sanitizeHtml } from './sanitize'

const html = (src: string, opts = {}) => renderMarkdown(src, opts).html
const dom = (s: string) => {
  const d = document.createElement('div')
  d.innerHTML = s
  return d
}

describe('XSS', () => {
  const attacks = [
    '<img src=x onerror="alert(1)">',
    '<a href="javascript:alert(1)">x</a>',
    '<a href="JaVaScRiPt:alert(1)">x</a>',
    '<a href="jav&#x09;ascript:alert(1)">x</a>',
    '<a href="&#106;avascript:alert(1)">x</a>',
    '<a href=" javascript:alert(1)">x</a>',
    '<a href="vbscript:msgbox(1)">x</a>',
    '<a href="data:text/html,<script>alert(1)</script>">x</a>',
    '<svg><script>alert(1)</script></svg>',
    '<svg onload=alert(1)>',
    '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>',
    '<style>body{display:none}</style>',
    '<script>alert(1)</script>',
    '<form action="https://evil.com"><input name=x></form>',
    '<object data="x.swf"></object><embed src="x.swf">',
    '<base href="https://evil.com/"><meta http-equiv="refresh" content="0;url=https://evil.com">',
    '<details open ontoggle=alert(1)><summary>x</summary></details>',
    '<div style="position:fixed;inset:0">overlay</div>',
    '<noscript><p title="</noscript><img src=x onerror=alert(1)>">',
  ]
  it.each(attacks)('%s', (a) => {
    const out = html(a)
    expect(out).not.toMatch(/<(script|style|form|input|object|embed|base|meta|svg|math)\b/i)
    expect(out).not.toMatch(/\son[a-z]+=/i)
    expect(out).not.toMatch(/javascript:|vbscript:|data:text/i)
    expect(out).not.toMatch(/style=/i)
  })

  it('剥掉用户写的 id / name / class（DOM clobbering、借用站内样式）', () => {
    const out = dom(html('<img name="cookie" id="currentUser" class="btn btn-primary" src="https://x/a.png"><form id=f>'))
    const img = out.querySelector('img')!
    expect(img.hasAttribute('id')).toBe(false)
    expect(img.hasAttribute('name')).toBe(false)
    expect(img.hasAttribute('class')).toBe(false)
  })

  it('只保留 md- 开头的标题锚点', () => {
    const out = dom(html('## 安装 Install\n\n<h2 id="app">x</h2>'))
    expect(out.querySelector('h2')!.id).toBe('md-安装-install')
    expect(out.querySelectorAll('[id]').length).toBe(1)
  })
})

describe('链接与图片', () => {
  it('外链统一 target=_blank 与 rel；站内 / mailto 不开新窗口', () => {
    const out = dom(html('[a](https://a.com) <a href="https://b.com" target="_self" rel="opener">b</a> <a href="mailto:x@y.z">m</a> [c](#md-x)'))
    const [a, b, m, c] = out.querySelectorAll('a')
    for (const el of [a, b]) {
      expect(el.target).toBe('_blank')
      expect(el.rel).toBe('noopener noreferrer nofollow')
    }
    expect(m.getAttribute('href')).toBe('mailto:x@y.z')
    expect(m.hasAttribute('target')).toBe(false)
    expect(c.getAttribute('href')).toBe('#md-x')
  })

  it('图片强制懒加载、不发 Referer', () => {
    const img = dom(html('![x](https://x/a.png) <img src="https://x/b.png">')).querySelectorAll('img')
    for (const el of img) {
      expect(el.getAttribute('loading')).toBe('lazy')
      expect(el.getAttribute('referrerpolicy')).toBe('no-referrer')
    }
  })

  it('local: 图片只在编辑器预览中放行，且格式受限', () => {
    expect(html('![x](local:img-abc123)')).not.toContain('local:')
    expect(html('![x](local:img-abc123)', { allowLocal: true })).toContain('src="local:img-abc123"')
    expect(html('<img src="local:../etc">', { allowLocal: true })).not.toContain('local:')
    expect(html('<a href="local:img-abc123">x</a>', { allowLocal: true })).not.toContain('local:')
  })

  it('data: 只允许图片类型', () => {
    expect(html('<img src="data:image/png;base64,AAAA">')).toContain('data:image/png')
    expect(html('<img src="data:text/html;base64,AAAA">')).not.toContain('data:')
  })

  it('srcset 逐项校验，地址中的逗号不会被拆开', () => {
    const img = dom(sanitizeHtml('<img srcset="https://c.com/w_100,h_200/a.png 1x, javascript:alert(1) 2x, https://c.com/b.png 3x">')).querySelector('img')!
    expect(img.getAttribute('srcset')).toBe('https://c.com/w_100,h_200/a.png 1x, https://c.com/b.png 3x')
  })
})

describe('parseSrcset', () => {
  it('按规范解析', () => {
    expect(parseSrcset('img-1x.png 1x, img-2x.png 2x')).toEqual([
      { url: 'img-1x.png', descriptor: '1x' },
      { url: 'img-2x.png', descriptor: '2x' },
    ])
    expect(parseSrcset('a,b.png 100w, c.png 200w')).toEqual([
      { url: 'a,b.png', descriptor: '100w' },
      { url: 'c.png', descriptor: '200w' },
    ])
    expect(parseSrcset('a.png,  b.png 2x,')).toEqual([
      { url: 'a.png', descriptor: '' },
      { url: 'b.png', descriptor: '2x' },
    ])
    expect(parseSrcset('  ')).toEqual([])
  })
})

describe('iframe 嵌入', () => {
  it.each([
    'https://player.bilibili.com/player.html?bvid=BV1xx411c7mD',
    'https://www.youtube.com/embed/dQw4w9WgXcQ',
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    'https://codesandbox.io/embed/abc',
  ])('放行 %s', (url) => expect(embedUrl(url)).toBe(url))

  it.each([
    'https://evil.com/www.youtube.com/embed/x',
    'https://www.youtube.com.evil.com/embed/x',
    'https://evil.com/?u=https://www.youtube.com/embed/x',
    'https://youtube.com/embed/x',
    'http://www.youtube.com/embed/x',
    'https://user@www.youtube.com/embed/x',
    'https://www.youtube.com:8443/embed/x',
    'https://www.youtube.com/watch?v=x',
    'https://www.youtube.com/embed/../watch?v=x',
    'https://www.youtube-nocookie.com/watch?v=x',
    'https://player.bilibili.com/other.html',
    'https://codesandbox.io/s/abc',
    'https://stackblitz.com/edit/abc',
    'https://stackblitz.com/edit/abc?embed=1',
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    '//www.youtube.com/embed/x',
    'constructor',
    '__proto__',
  ])('拒绝 %s', (url) => expect(embedUrl(url)).toBeNull())

  it('白名单内的 iframe 只保留受控属性并包上 16:9 容器', () => {
    const out = dom(html('<iframe src="https://www.youtube.com/embed/x" style="position:fixed" onload="alert(1)" sandbox="allow-top-navigation" srcdoc="<script>alert(1)</script>" width="9999" name="w"></iframe>'))
    const f = out.querySelector('iframe')!
    expect(f.parentElement!.className).toBe('md-embed')
    expect(f.getAttribute('src')).toBe('https://www.youtube.com/embed/x')
    expect(f.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin allow-presentation allow-popups')
    expect(f.getAttribute('loading')).toBe('lazy')
    expect(f.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin')
    expect([...f.attributes].map((a) => a.name).sort()).toEqual(['allow', 'allowfullscreen', 'loading', 'referrerpolicy', 'sandbox', 'src', 'title'])
  })

  it('不在白名单的 iframe 直接移除', () => {
    expect(html('<iframe src="https://evil.com/"></iframe>')).not.toContain('iframe')
    expect(html('<iframe srcdoc="<script>alert(1)</script>"></iframe>')).not.toContain('iframe')
  })

  it("embeds: 'link' 时只显示链接", () => {
    const out = dom(html('<iframe src="https://www.youtube.com/embed/x"></iframe>', { embeds: 'link' }))
    expect(out.querySelector('iframe')).toBeNull()
    expect(out.querySelector('a')!.href).toBe('https://www.youtube.com/embed/x')
  })
})

describe('README 常见写法', () => {
  it('居中 logo、picture 深浅色、details、kbd、表格对齐', () => {
    const src = [
      '<p align="center"><img src="https://x/logo.png" width="120" alt="logo"></p>',
      '',
      '<picture><source media="(prefers-color-scheme: dark)" srcset="https://x/dark.png"><img src="https://x/light.png"></picture>',
      '',
      '<details><summary>More</summary>',
      '',
      'Press <kbd>Ctrl</kbd>+<kbd>C</kbd> H<sub>2</sub>O',
      '',
      '</details>',
      '',
      '| a | b |',
      '|:-:|--:|',
      '| 1 | 2 |',
    ].join('\n')
    const out = dom(html(src))
    expect(out.querySelector('p[align="center"] img[width="120"]')).not.toBeNull()
    expect(out.querySelector('picture source')!.getAttribute('media')).toBe('(prefers-color-scheme: dark)')
    expect(out.querySelector('details summary')!.textContent).toBe('More')
    expect(out.querySelectorAll('kbd').length).toBe(2)
    expect(out.querySelector('sub')!.textContent).toBe('2')
    expect(out.querySelector('.md-table th')!.getAttribute('align')).toBe('center')
    expect(out.querySelector('.md-table td:last-child')!.getAttribute('align')).toBe('right')
  })

  it('代码块保留语言 class，转义的 HTML 仍是文本', () => {
    const out = dom(html('```js\nconst a = "<img src=x onerror=alert(1)>"\n```'))
    expect(out.querySelector('code')!.className).toBe('language-js')
    expect(out.querySelector('img')).toBeNull()
  })
})
