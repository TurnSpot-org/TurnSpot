import { xpDay } from '../../shared/rules'

/** 以本地时区格式化为 YYYY-MM-DD，便于直接与 <input type="date"> 对接 */
export function formatLocalDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * ISO 时间 → 站点日期 YYYY-MM-DD（北京时间）。
 * 每批内容在北京时间 0:00 公开（UTC 前一天 16:00），按浏览器时区计算会让 UTC+8 以西的访客看到前一天。
 */
export const localDay = (iso: string) => xpDay(Date.parse(iso))

/** 站点日期（北京时间）的 N 天前；北京时间没有夏令时，可直接按毫秒相减 */
export const daysAgoStr = (days: number): string => xpDay(Date.now() - days * 86_400_000)
