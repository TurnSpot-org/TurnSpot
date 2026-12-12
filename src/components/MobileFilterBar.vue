<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import TagIcon from './TagIcon.vue'
import { useI18n } from '../i18n'
import type { TagItem } from '../types'

/** 小屏首页筛选栏：分区横向滑动，其余条件收进底部面板 */
const props = defineProps<{ tags: TagItem[]; counts: Record<string, number>; summary: string; active: boolean }>()
const emit = defineEmits<{ open: [] }>()
const label = defineModel<string>('label', { required: true })
const { t } = useI18n()

const enabled = computed(() => props.tags.filter((tag) => tag.enabled))

// 选中的分区滚动到可见范围
const row = ref<HTMLElement | null>(null)
function reveal(smooth = true) {
  void nextTick(() => {
    const el = row.value?.querySelector<HTMLElement>('[aria-current="true"]')
    el?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: smooth ? 'smooth' : 'auto' })
  })
}
watch(label, () => reveal())
onMounted(() => reveal(false))
</script>

<template>
  <div class="mfilter">
    <nav ref="row" class="mfilter-chips" aria-label="Label">
      <button
        v-for="tag in enabled"
        :key="tag.id"
        type="button"
        class="mfilter-chip"
        :aria-current="tag.id === label"
        @click="label = tag.id"
      >
        <TagIcon :id="tag.id" :icon="tag.icon" :color="tag.color" />
        <span>{{ tag.id }}</span>
        <span class="count">{{ counts[tag.id] ?? 0 }}</span>
      </button>
    </nav>
    <button type="button" class="btn mfilter-btn" :class="{ 'is-active': active }" :aria-label="`${t('filters')}: ${summary}`" aria-haspopup="dialog" @click="emit('open')">
      <AppIcon name="calendar" size="sm" />
      <span class="truncate">{{ summary }}</span>
      <AppIcon name="chevron-down" size="sm" class="muted" />
    </button>
  </div>
</template>
