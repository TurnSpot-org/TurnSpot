<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { legalHref, type LegalDoc } from '../composables/useRoute'
import { useI18n } from '../i18n'
import { renderMarkdown } from '../utils/markdown'
import { LEGAL_UPDATED } from '../site'
import '../styles/markdown.css'
import '../styles/legal.css'

const props = defineProps<{ doc: LegalDoc }>()

const { t, lang } = useI18n()

// 各语言的 Markdown 原文按需加载
const sources = import.meta.glob<string>('../legal/*.md', { query: '?raw', import: 'default' })

const html = ref('')
const failed = ref(false)
watch(
  [() => props.doc, lang],
  async ([doc, l]) => {
    failed.value = false
    const load = sources[`../legal/${doc}.${l}.md`] ?? sources[`../legal/${doc}.en.md`]
    try {
      html.value = renderMarkdown(await load()).html
    } catch {
      failed.value = true
    }
  },
  { immediate: true },
)

const docs = computed<{ id: LegalDoc; label: string }[]>(() => [
  { id: 'privacy', label: t('privacyPolicy') },
  { id: 'terms', label: t('termsOfService') },
])
</script>

<template>
  <div class="legal-page">
    <nav class="legal-nav" :aria-label="t('legalNav')">
      <a
        v-for="d in docs"
        :key="d.id"
        :href="legalHref(d.id)"
        class="legal-tab"
        :class="{ 'is-active': d.id === doc }"
        :aria-current="d.id === doc ? 'page' : undefined"
      >{{ d.label }}</a>
    </nav>

    <p v-if="failed" class="muted">{{ t('errGeneric') }}</p>
    <template v-else-if="html">
      <article class="markdown-body legal-body" v-html="html" />
      <p class="legal-updated muted">{{ t('legalUpdated', { d: LEGAL_UPDATED }) }}</p>
    </template>
    <div v-else class="legal-loading" aria-busy="true" />
  </div>
</template>
