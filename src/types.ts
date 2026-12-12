import type { Device } from '../shared/geo'

export type Lang = 'zh' | 'en' | 'ja'
export type ThemeMode = 'system' | 'light' | 'dark'
export type RankKey = 'week' | 'month' | 'year' | 'total'

/** `og`：按标题自动生成的默认封面（类似 GitHub social preview） */
export type CoverKind = 'editor' | 'schema' | 'slots' | 'rogue' | 'heartbeat' | 'og'

export type IconName =
  | 'search' | 'chevron-down' | 'check' | 'monitor' | 'sun' | 'moon' | 'user' | 'settings'
  | 'log-out' | 'layers' | 'bar-chart' | 'sparkles' | 'calendar' | 'calendar-days' | 'award'
  | 'trophy' | 'star' | 'bookmark' | 'more-horizontal' | 'eye' | 'inbox' | 'arrow-up' | 'arrow-down' | 'layout-grid' | 'wrench'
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

/** 已发布的项目 / 文章（服务端返回） */
export interface Project {
  id: number
  kind: SubmissionKind
  /** 投稿人的 TurnSpot ID */
  author: string
  /** 仓库所有者与仓库名；独立文章为作者与标题短名 */
  owner: string
  name: string
  /** 仓库地址；独立文章为 null */
  url: string | null
  /** 一句话标题 */
  title: string
  /** 核心提纲，允许 `code` 片段（反引号包裹） */
  outline: string
  category: string
  tags: string[]
  language: { name: string; color: string }
  /** GitHub 上的 Star 数（定时同步）；独立文章为 0 */
  stars: number
  /** 站内收藏人数 */
  favorites: number
  forks: number
  views: number
  /** 周 / 月 / 年新增 Star */
  gain: { week: number; month: number; year: number }
  /** 发布（过审）时间，ISO */
  publishedAt: string
  cover: CoverKind
  /** 自定义封面图（优先于 cover），加载失败时回退到 cover */
  coverImage?: string
}

export interface ProjectDetail extends Project {
  /** Markdown 正文：GitHub 导入的项目为仓库 README */
  body: string
}

export interface Author {
  handle: string
  /** 昵称 */
  name: string
  bio: string
  /** 关注者人数；未从服务端取得时为 0 */
  followers: number
  /** 正在关注的人数 */
  following: number
  location?: string
  website?: string
  /** 社交账号链接（最多 4 个） */
  socials?: string[]
  /** 公开邮箱 */
  email?: string
  avatarUrl?: string | null
  /** 注册序号 */
  uid?: number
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

/** removed：过审后被管理员下架 */
export type SubmissionStatus = 'pending' | 'approved' | 'rejected' | 'removed'

/** 我的投稿（服务端返回） */
export interface Submission {
  id: number
  kind: SubmissionKind
  status: SubmissionStatus
  title: string
  description: string
  cover: string
  category: string
  tags: string[]
  /** 仓库地址；独立文章为 null */
  url: string | null
  owner: string | null
  name: string | null
  /** 被拒理由 */
  reviewNote: string
  createdAt: string
  reviewedAt: string | null
  /** 排期的公开时间；晚于当前时间表示已过审、排队待公开 */
  publishAt: string | null
}

/** 新建投稿的请求体 */
export type SubmissionInput =
  | { kind: 'repo'; title: string; description: string; cover: string; repo: string; category: string; tags: string[] }
  | { kind: 'article'; title: string; description: string; cover: string; repo: string; category: string; tags: string[]; body: string }
  | { kind: 'post'; title: string; description: string; cover: string; body: string }

/** 收件箱通知（服务端返回） */
export interface InboxItem {
  id: number
  /** published：排期到点、已公开 */
  kind: 'submitted' | 'approved' | 'published' | 'rejected' | 'removed'
  submissionId: number | null
  submissionKind: SubmissionKind
  title: string
  /** 被拒理由 */
  note: string
  createdAt: string
  read: boolean
  /** approved 通知：投稿当前排期的公开时间（会随重排变化） */
  publishAt: string | null
}
