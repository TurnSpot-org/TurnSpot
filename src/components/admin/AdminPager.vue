<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '../../i18n'

const props = defineProps<{ page: number; total: number; pageSize: number; href: (page: number) => string }>()
const { t } = useI18n()
const pages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))
</script>

<template>
  <nav v-if="pages > 1" class="admin-pager" :aria-label="t('pageOf', { n: page, total: pages })">
    <a v-if="page > 1" class="btn" :href="href(page - 1)" rel="prev">{{ t('prevPage') }}</a>
    <span v-else class="btn" aria-disabled="true">{{ t('prevPage') }}</span>
    <span class="muted">{{ t('pageOf', { n: page, total: pages }) }}</span>
    <a v-if="page < pages" class="btn" :href="href(page + 1)" rel="next">{{ t('nextPage') }}</a>
    <span v-else class="btn" aria-disabled="true">{{ t('nextPage') }}</span>
  </nav>
</template>
