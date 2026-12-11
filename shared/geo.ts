/**
 * IP 属地：中国大陆显示到省级，其余国家/地区只显示国家或地区名（名称由前端 Intl.DisplayNames 生成）。
 * 代码为 ISO 3166-2:CN 的后缀（与 Cloudflare `cf-region-code` 一致）。
 * 港澳台在 IP 数据中是独立的国家/地区代码（HK / MO / TW），不在此表内。
 */
export const CN_REGIONS: Record<string, readonly [zh: string, en: string, ja: string]> = {
  AH: ['安徽', 'Anhui', '安徽'],
  BJ: ['北京', 'Beijing', '北京'],
  CQ: ['重庆', 'Chongqing', '重慶'],
  FJ: ['福建', 'Fujian', '福建'],
  GD: ['广东', 'Guangdong', '広東'],
  GS: ['甘肃', 'Gansu', '甘粛'],
  GX: ['广西', 'Guangxi', '広西'],
  GZ: ['贵州', 'Guizhou', '貴州'],
  HA: ['河南', 'Henan', '河南'],
  HB: ['湖北', 'Hubei', '湖北'],
  HE: ['河北', 'Hebei', '河北'],
  HI: ['海南', 'Hainan', '海南'],
  HL: ['黑龙江', 'Heilongjiang', '黒竜江'],
  HN: ['湖南', 'Hunan', '湖南'],
  JL: ['吉林', 'Jilin', '吉林'],
  JS: ['江苏', 'Jiangsu', '江蘇'],
  JX: ['江西', 'Jiangxi', '江西'],
  LN: ['辽宁', 'Liaoning', '遼寧'],
  NM: ['内蒙古', 'Inner Mongolia', '内モンゴル'],
  NX: ['宁夏', 'Ningxia', '寧夏'],
  QH: ['青海', 'Qinghai', '青海'],
  SC: ['四川', 'Sichuan', '四川'],
  SD: ['山东', 'Shandong', '山東'],
  SH: ['上海', 'Shanghai', '上海'],
  SN: ['陕西', 'Shaanxi', '陝西'],
  SX: ['山西', 'Shanxi', '山西'],
  TJ: ['天津', 'Tianjin', '天津'],
  XJ: ['新疆', 'Xinjiang', '新疆'],
  XZ: ['西藏', 'Tibet', 'チベット'],
  YN: ['云南', 'Yunnan', '雲南'],
  ZJ: ['浙江', 'Zhejiang', '浙江'],
}

/** 评论发布设备（由服务端解析 User-Agent 得出，空字符串表示未知） */
export const DEVICES = ['iphone', 'ipad', 'android', 'harmonyos', 'mac', 'windows', 'linux', 'chromeos'] as const
export type Device = (typeof DEVICES)[number] | ''
