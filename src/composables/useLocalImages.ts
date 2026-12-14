import { ref } from 'vue'

/**
 * 编辑器中粘贴 / 拖入的本地图片。
 * 正文里写作 `![name](local:img-xxx)`，也可写在原始 HTML 中（`<img src="local:img-xxx">`），
 * 预览时替换为 blob URL；
 * 避免把大段 base64 塞进正文，也不上传到任何地方。
 */
const images = new Map<string, string>()
const version = ref(0)

export const MAX_IMAGE_MB = 10

export function addLocalImage(file: File): string {
  const id = `img-${Math.random().toString(36).slice(2, 10)}`
  images.set(id, URL.createObjectURL(file))
  version.value++
  return id
}

/** 把渲染结果中的 local: 图片地址替换为可显示的 blob URL */
export function resolveLocalImages(html: string): string {
  void version.value // 建立响应式依赖
  return html.replace(/src="local:(img-[a-z0-9]+)"/g, (m, id: string) => {
    const url = images.get(id)
    return url ? `src="${url}"` : m
  })
}

/** 正文中的本地图片引用（Markdown 与原始 HTML 两种写法） */
const LOCAL_REF = /\blocal:(img-[a-z0-9]+)\b/g

export const hasLocalImages = (text: string) => new RegExp(LOCAL_REF.source).test(text)

export const localImageIds = (text: string) => [...new Set([...text.matchAll(LOCAL_REF)].map((m) => m[1]))]

/** 把正文中的本地图片引用换成上传后的地址；没有对应地址的保持不变 */
export const replaceLocalRefs = (text: string, urls: Map<string, string>) =>
  text.replace(LOCAL_REF, (m, id: string) => urls.get(id) ?? m)

/** 本地图片对应的 blob URL；刷新页面后会丢失 */
export const localImageUrl = (id: string) => images.get(id)
