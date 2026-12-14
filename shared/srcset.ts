export interface SrcsetCandidate {
  url: string
  /** 宽度 / 倍率描述符，如 `2x`、`100w`；可为空 */
  descriptor: string
}

const isSpace = (ch: string) => ch === ' ' || ch === '\t' || ch === '\n' || ch === '\f' || ch === '\r'

/**
 * 按 HTML 规范解析 srcset：地址是一段连续的非空白字符（可以含逗号，如 `w_100,h_200`），
 * 逗号只有出现在地址末尾或描述符之后才是分隔符，因此不能简单地 split(',')。
 */
export function parseSrcset(input: string): SrcsetCandidate[] {
  const out: SrcsetCandidate[] = []
  const n = input.length
  let i = 0
  while (i < n) {
    while (i < n && (isSpace(input[i]) || input[i] === ',')) i++
    if (i >= n) break
    const start = i
    while (i < n && !isSpace(input[i])) i++
    let url = input.slice(start, i)
    let descriptor = ''
    if (url.endsWith(',')) {
      url = url.replace(/,+$/, '')
    } else {
      // 描述符一直到括号外的下一个逗号
      const from = i
      let depth = 0
      for (; i < n; i++) {
        const ch = input[i]
        if (ch === '(') depth++
        else if (ch === ')') depth = Math.max(0, depth - 1)
        else if (ch === ',' && depth === 0) break
      }
      descriptor = input.slice(from, i).trim().replace(/\s+/g, ' ')
      i++
    }
    if (url) out.push({ url, descriptor })
  }
  return out
}

export const serializeSrcset = (list: SrcsetCandidate[]) =>
  list.map((c) => (c.descriptor ? `${c.url} ${c.descriptor}` : c.url)).join(', ')
