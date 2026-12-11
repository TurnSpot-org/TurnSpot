<script setup lang="ts">
import { computed } from 'vue'
import { levelOf } from '../../shared/rules'
import { useI18n } from '../i18n'

const props = defineProps<{ xp: number }>()
const { t } = useI18n()
const lv = computed(() => levelOf(props.xp))
</script>

<template>
  <span
    class="level-badge mono"
    :class="`level-${lv}`"
    :title="t('levelBadge', { n: lv, xp: xp })"
    :aria-label="t('levelBadge', { n: lv, xp: xp })"
  >LV{{ lv }}</span>
</template>
