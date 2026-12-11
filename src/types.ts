import type { Device } from '../shared/geo'

export type Lang = 'zh' | 'en' | 'ja'
export type ThemeMode = 'system' | 'light' | 'dark'
export type RankKey = 'week' | 'month' | 'year' | 'total'

/** `og`：按标题自动生成的默认封面（类似 GitHub social preview） */
export type CoverKind = 'editor' | 'schema' | 'slots' | 'rogue' | 'heartbeat' | 'og'

export type IconName =
  | 'search' | 'chevron-down' | 'check' | 'monitor' | 'sun' | 'moon' | 'user' | 'settings'
  | 'log-out' | 'layers' | 'bar-chart' | 'sparkles' | 'calendar' | 'calendar-days' | 'award'
  | 'trophy' | 'star' | 'eye' | 'inbox' | 'arrow-up' | 'arrow-down' | 'layout-grid' | 'wrench'
  | 'cpu' | 'gamepad' | 'file-text' | 'pen-tool' | 'server' | 'shield' | 'terminal' | 'hexagon'
  | 'blocks' | 'database' | 'zap' | 'corner-down-left' | 'git-fork' | 'repo' | 'cog' | 'gamepad-2'
  | 'arrow-left' | 'external-link' | 'list' | 'message' | 'clock' | 'heart' | 'trash' | 'refresh-cw'
  | 'upload' | 'plus' | 'check-circle' | 'alert-circle' | 'alert' | 'loader' | 'code' | 'bold' | 'italic'
  | 'link-2' | 'heading' | 'quote' | 'image' | 'x' | 'columns' | 'list-ordered' | 'list-checks' | 'info'
  | 'globe' | 'plug' | 'package' | 'cloud' | 'home' | 'network' | 'test-tube' | 'book-open' | 'palette'
  | 'film' | 'music' | 'wifi' | 'bot' | 'wallet' | 'graduation-cap' | 'flask' | 'smartphone'
  | 'brand-apple' | 'brand-android' | 'brand-windows' | 'brand-linux' | 'brand-wechat' | 'puzzle' | 'mail'
  | 'reply' | 'map-pin' | 'tablet' | 'brand-github'

/** 标签分组：领域 / 平台 / 语言 / 内容 */
export type TagGroup = 'topic' | 'platform' | 'language' | 'content'

export interface TagItem {
  id: string
  icon: IconName
  enabled: boolean
  locked?: boolean
  group: TagGroup
  /** 语言标签的色点（GitHub Linguist 配色），有值时代替图标显示 */
  color?: string
  /** GitHub topics 与搜索别名（小写） */
  keywords?: string[]
}

export interface Project {
  id: number
  owner: string
  name: string
  /** 一句话标题 */
  title: string
  /** 核心提纲，允许 `code` 片段（反引号包裹） */
  outline: string
  category: string
  tags: string[]
  language: { name: string; color: string }
  stars: number
  forks: number
  views: number
  /** 周 / 月 / 年新增 Star */
  gain: { week: number; month: number; year: number }
  /** 距今天数，运行时转换为日期 */
  daysAgo: number
  selected: boolean
  cover: CoverKind
  /** 自定义封面图（优先于 cover），加载失败时回退到 cover */
  coverImage?: string
}

export interface Author {
  handle: string
  /** 昵称 */
  name: string
  bio: string
  followers: number
  /** 关注的用户 handle */
  following: string[]
  location?: string
  website?: string
  /** 社交账号链接（最多 4 个） */
  socials?: string[]
  /** 公开邮箱 */
  email?: string
  avatarUrl?: string | null
}

/** 接口返回的评论（扁平列表，回复通过 parentId 挂到顶层评论） */
export interface CommentItem {
  id: number
  /** 顶层评论为 null */
  parentId: number | null
  body: string
  /** ISO 时间 */
  createdAt: string
  author: { handle: string; name: string; avatarUrl: string | null }
  /** 回复「某条回复」时被回复的人 */
  replyTo: { handle: string; name: string } | null
  /** IP 属地：国家/地区代码 + 中国大陆省级代码 */
  geo: { country: string; region: string }
  device: Device
  likes: number
  liked: boolean
}

/** repo：从 GitHub 导入的项目；article：用 Markdown 介绍的项目；post：独立文章（分区固定为 Article） */
export type SubmissionKind = 'repo' | 'article' | 'post'

/** 本地保存的投稿记录（纯前端演示） */
export interface Submission {
  id: string
  kind: SubmissionKind
  title: string
  owner: string
  name: string
  category: string
  tags: string[]
  /** 仓库地址；历史文章投稿可能没有此字段 */
  url?: string
  createdAt: string
  status: 'pending'
}

/** 收件箱通知（纯前端：由本地投稿行为生成） */
export interface InboxItem {
  id: string
  kind: 'submitted'
  submissionId: string
  submissionKind: SubmissionKind
  title: string
  href: string
  createdAt: string
  read: boolean
}
