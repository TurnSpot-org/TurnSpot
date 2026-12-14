import { describe, expect, it } from 'vitest'
import { hasLocalImages, localImageIds, replaceLocalRefs } from './useLocalImages'

describe('本地图片引用', () => {
  const body = [
    '![a](local:img-aa1)',
    '<p align="center"><img src="local:img-bb2" width="200"></p>',
    "<img src='local:img-aa1'>",
    '![c](https://x/c.png)',
  ].join('\n')

  it('同时识别 Markdown 与原始 HTML 两种写法，去重', () => {
    expect(hasLocalImages(body)).toBe(true)
    expect(hasLocalImages('![c](https://x/c.png) <img src="https://x/d.png">')).toBe(false)
    expect(localImageIds(body)).toEqual(['img-aa1', 'img-bb2'])
  })

  it('上传后全部替换为站内地址', () => {
    const urls = new Map([['img-aa1', '/uploads/a.png'], ['img-bb2', '/uploads/b.png']])
    expect(replaceLocalRefs(body, urls)).toBe([
      '![a](/uploads/a.png)',
      '<p align="center"><img src="/uploads/b.png" width="200"></p>',
      "<img src='/uploads/a.png'>",
      '![c](https://x/c.png)',
    ].join('\n'))
  })
})
