/** 以本地时区格式化为 YYYY-MM-DD，便于直接与 <input type="date"> 对接 */
export function formatLocalDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** ISO 时间 → 本地日期 YYYY-MM-DD */
export const localDay = (iso: string) => formatLocalDate(new Date(iso))

export function daysAgoStr(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return formatLocalDate(d)
}
