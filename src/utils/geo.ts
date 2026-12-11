import { CN_REGIONS, type Device } from '../../shared/geo'
import type { IconName, Lang } from '../types'

const LANG_INDEX: Record<Lang, 0 | 1 | 2> = { zh: 0, en: 1, ja: 2 }
const regionNames = new Map<Lang, Intl.DisplayNames>()

/** IP 属地名称：中国大陆到省级，其余为国家/地区名；未知返回空字符串 */
export function geoName(geo: { country: string; region: string }, lang: Lang): string {
  if (!geo.country) return ''
  if (geo.country === 'CN' && geo.region && CN_REGIONS[geo.region]) return CN_REGIONS[geo.region][LANG_INDEX[lang]]
  let names = regionNames.get(lang)
  if (!names) regionNames.set(lang, (names = new Intl.DisplayNames([lang], { type: 'region' })))
  try {
    return names.of(geo.country) ?? geo.country
  } catch {
    return geo.country
  }
}

export const DEVICE_INFO: Record<Exclude<Device, ''>, { label: string; icon: IconName }> = {
  iphone: { label: 'iPhone', icon: 'smartphone' },
  ipad: { label: 'iPad', icon: 'tablet' },
  android: { label: 'Android', icon: 'smartphone' },
  harmonyos: { label: 'HarmonyOS', icon: 'smartphone' },
  mac: { label: 'Mac', icon: 'monitor' },
  windows: { label: 'Windows', icon: 'monitor' },
  linux: { label: 'Linux', icon: 'monitor' },
  chromeos: { label: 'ChromeOS', icon: 'monitor' },
}
