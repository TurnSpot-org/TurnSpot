<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { projectHref } from '../composables/useRoute'
import { useI18n } from '../i18n'
import '../styles/badge.css'

const props = defineProps<{ id: number; owner: string; name: string }>()
const { t } = useI18n()

const base = computed(() => `${location.origin}/api/badge/${encodeURIComponent(props.owner)}/${encodeURIComponent(props.name)}`)
const page = computed(() => `${location.origin}/${projectHref(props.id)}`)

// 展示型用 <picture>，GitHub 会按读者的主题切换深浅色
const variants = computed(() => [
  {
    key: 'featured',
    label: t('badgeFeatured'),
    src: base.value,
    height: 54,
    code: `<a href="${page.value}"><picture><source media="(prefers-color-scheme: dark)" srcset="${base.value}?theme=dark"><img alt="Featured on TurnSpot" src="${base.value}" height="54"></picture></a>`,
  },
  {
    key: 'compact',
    label: t('badgeCompact'),
    src: `${base.value}?style=compact`,
    height: 20,
    code: `[![TurnSpot](${base.value}?style=compact)](${page.value})`,
  },
])

const copied = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
async function copy(key: string, code: string) {
  await navigator.clipboard.writeText(code)
  copied.value = key
  clearTimeout(timer)
  timer = setTimeout(() => (copied.value = ''), 2000)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="badge-rows">
    <div v-for="v in variants" :key="v.key" class="badge-row">
      <div class="badge-row-head">
        <span class="badge-label">{{ v.label }}</span>
        <button type="button" class="btn badge-copy-btn" :class="{ 'is-copied': copied === v.key }" @click="copy(v.key, v.code)">
          <AppIcon :name="copied === v.key ? 'check' : 'code'" size="sm" />{{ copied === v.key ? t('badgeCopied') : t('badgeCopy') }}
        </button>
      </div>
      <img :src="v.src" :alt="v.label" :height="v.height" class="badge-preview" />
      <code class="badge-code">{{ v.code }}</code>
    </div>
  </div>
</template>
