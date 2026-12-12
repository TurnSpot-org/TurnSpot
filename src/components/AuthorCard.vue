<script setup lang="ts">
import { computed, ref } from 'vue'
import UserAvatar from './UserAvatar.vue'
import AppIcon from './AppIcon.vue'
import { useFollows } from '../composables/useFollows'
import { useAccount } from '../composables/useAccount'
import { useI18n } from '../i18n'
import { userHref } from '../composables/useRoute'
import type { Author } from '../types'

const props = defineProps<{ author: Author; projectCount: number }>()
const emit = defineEmits<{ showProjects: [] }>()

const { t, formatCompact } = useI18n()
const { isFollowing, isFollowBusy, toggleFollow } = useFollows()
const { id: myHandle } = useAccount()

const followed = computed(() => isFollowing(props.author.handle))
const isSelf = computed(() => props.author.handle === myHandle.value)

const bump = ref(false)
const failed = ref(false)
async function onFollow() {
  failed.value = false
  bump.value = false
  requestAnimationFrame(() => (bump.value = true))
  try {
    await toggleFollow(props.author.handle)
  } catch {
    failed.value = true
  }
}
</script>

<template>
  <section class="box side-card author-card">
    <div class="author-row">
      <a :href="userHref(author.handle)" tabindex="-1"><UserAvatar :handle="author.handle" :size="48" /></a>
      <div class="author-info">
        <a :href="userHref(author.handle)" class="author-nickname truncate">{{ author.name }}</a>
        <p v-if="author.bio" class="author-bio" :title="author.bio">{{ author.bio }}</p>
      </div>
    </div>
    <div class="author-footer">
      <div class="author-stats mono">
        <span>{{ t('followers', { n: formatCompact(author.followers) }) }}</span>
        <span>·</span>
        <button type="button" class="link-btn" @click="emit('showProjects')">{{ t('projectsCount', { n: projectCount }) }}</button>
      </div>
      <button
          v-if="!isSelf"
          type="button"
          class="btn follow-btn"
          :class="{ 'is-following': followed, bump }"
          :aria-pressed="followed"
          :disabled="isFollowBusy(author.handle)"
          :title="failed ? t('followFailed') : undefined"
          @click="onFollow"
          @animationend="bump = false"
        >
          <AppIcon :name="followed ? 'check' : 'user'" size="sm" />
          {{ followed ? t('following') : t('follow') }}
      </button>
    </div>
  </section>
</template>
