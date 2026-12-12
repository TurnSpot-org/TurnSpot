<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from '../AppIcon.vue'
import { useDropdown } from '../../composables/useDropdown'
import { useInbox } from '../../composables/useInbox'
import { MY_SUBMISSIONS_HREF, newHref, projectHref } from '../../composables/useRoute'
import { useI18n } from '../../i18n'
import type { InboxItem } from '../../types'

/** GitHub 同款 Inbox 按钮：有未读时右上角显示蓝点 */
const { t, formatRelative } = useI18n()
const { items, unread, markRead, markAllRead, remove } = useInbox()
const root = ref<HTMLElement | null>(null)
const menu = useDropdown(root)

const label = computed(() => (unread.value ? `${t('inbox')} · ${t('inboxUnread', { n: unread.value })}` : t('inbox')))

const REASON = { submitted: 'inboxSubmitted', approved: 'inboxApproved', rejected: 'inboxRejected', removed: 'inboxRemoved' } as const
const ICON = { submitted: 'clock', approved: 'check-circle', rejected: 'alert-circle', removed: 'alert-circle' } as const
/** 过审的直接打开项目页，其余去投稿记录 */
const hrefOf = (n: InboxItem) =>
  n.kind === 'approved' && n.submissionId ? projectHref(n.submissionId) : n.submissionKind === 'post' ? newHref('article') : MY_SUBMISSIONS_HREF

function open(n: InboxItem) {
  markRead(n.id)
  menu.close()
}
</script>

<template>
  <div ref="root" class="menu-wrap">
    <button
      type="button"
      class="btn btn-icon header-inbox"
      :class="{ 'has-unread': unread }"
      :title="label"
      :aria-label="label"
      aria-haspopup="dialog"
      :aria-expanded="menu.open.value"
      @click="menu.toggle"
    >
      <AppIcon name="inbox" />
    </button>
    <Transition name="dropdown">
      <div v-if="menu.open.value" class="dropdown inbox-panel" role="dialog" :aria-label="t('inbox')">
        <div class="inbox-head">
          <strong>{{ t('inbox') }}</strong>
          <button v-if="unread" type="button" class="link-btn" @click="markAllRead">{{ t('inboxMarkAll') }}</button>
        </div>
        <ul v-if="items.length" class="inbox-list">
          <li v-for="n in items" :key="n.id" class="inbox-row">
            <a :href="hrefOf(n)" class="inbox-item" :class="{ 'is-unread': !n.read }" @click="open(n)">
              <AppIcon :name="n.submissionKind === 'post' ? 'file-text' : 'repo'" size="sm" class="inbox-icon" />
              <span class="inbox-main">
                <span class="inbox-context">
                  {{ n.submissionKind === 'post' ? t('inboxArticle') : t('inboxProject') }} ·
                  <time :datetime="n.createdAt">{{ formatRelative(n.createdAt) }}</time>
                </span>
                <span class="inbox-title">{{ n.title }}</span>
                <span class="inbox-reason" :class="`is-${n.kind}`"><AppIcon :name="ICON[n.kind]" size="sm" />{{ t(REASON[n.kind]) }}</span>
                <span v-if="(n.kind === 'rejected' || n.kind === 'removed') && n.note" class="inbox-note">{{ n.note }}</span>
              </span>
              <span v-if="!n.read" class="inbox-dot" :aria-label="t('inboxUnreadOne')" />
            </a>
            <button type="button" class="inbox-delete" :aria-label="t('inboxDelete', { title: n.title })" :title="t('inboxDelete', { title: n.title })" @click="remove(n.id)">
              <AppIcon name="x" size="sm" />
            </button>
          </li>
        </ul>
        <div v-else class="inbox-empty">
          <AppIcon name="inbox" />
          <strong>{{ t('inboxEmpty') }}</strong>
          <span>{{ t('inboxEmptySub') }}</span>
        </div>
      </div>
    </Transition>
  </div>
</template>
