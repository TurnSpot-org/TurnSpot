<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import { useI18n } from '../i18n'
import { filterByQuery, highlightParts, parseQuery } from '../utils/search'
import type { Project } from '../types'

const props = defineProps<{ projects: Project[] }>()
const emit = defineEmits<{ apply: [query: string] }>()

const { t, formatCompact } = useI18n()

const SYNTAX = ['tag:AI', 'tag:Tools', 'tag:Rust', 'author:@lin', 'stars:>500']

const dialog = ref<HTMLDialogElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
const resultsEl = ref<HTMLElement | null>(null)
const query = ref('')
const active = ref(0)
const visible = ref(false)
let closeTimer = 0

const matches = computed(() => filterByQuery(props.projects, query.value))
const terms = computed(() => parseQuery(query.value).terms)

watch(query, () => (active.value = 0))

function open(initial: string) {
  const el = dialog.value
  if (!el) return
  clearTimeout(closeTimer)
  query.value = initial
  if (!el.open) el.showModal()
  requestAnimationFrame(() => (visible.value = true))
  nextTick(() => input.value?.select())
}

function close() {
  visible.value = false
  clearTimeout(closeTimer)
  closeTimer = window.setTimeout(() => dialog.value?.close(), 180)
}

function apply(value = query.value) {
  emit('apply', value.trim())
  close()
}

function insertSyntax(token: string) {
  query.value = `${query.value.trimEnd()} ${token} `.trimStart()
  input.value?.focus()
}

function moveActive(delta: number) {
  const n = matches.value.length
  if (!n) return
  active.value = (active.value + delta + n) % n
  nextTick(() => resultsEl.value?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' }))
}

function onKeydown(e: KeyboardEvent) {
  if (e.isComposing) return
  if (e.key === 'ArrowDown') { e.preventDefault(); moveActive(1) }
  else if (e.key === 'ArrowUp') { e.preventDefault(); moveActive(-1) }
  else if (e.key === 'Enter') { e.preventDefault(); apply() }
}

// 点击遮罩（dialog 自身而非内容）关闭
function onDialogClick(e: MouseEvent) {
  if (e.target === dialog.value) close()
}

defineExpose({ open })
</script>

<template>
  <dialog
    ref="dialog"
    class="search-dialog"
    :class="{ 'is-visible': visible }"
    aria-label="Search"
    @cancel.prevent="close"
    @click="onDialogClick"
  >
    <div class="search-head">
      <AppIcon name="search" class="muted" />
      <input
        ref="input"
        v-model="query"
        type="text"
        autocomplete="off"
        spellcheck="false"
        role="combobox"
        aria-controls="searchResults"
        :aria-expanded="true"
        :aria-activedescendant="matches.length ? `sr-${matches[active]?.id}` : undefined"
        :placeholder="t('searchModalPlaceholder')"
        @keydown="onKeydown"
      />
      <button v-if="query" type="button" class="link-btn mono" @click="query = ''; input?.focus()">Clear</button>
      <button type="button" class="kbd kbd-btn search-esc" @click="close">ESC</button>
      <button type="button" class="link-btn search-cancel" @click="close">{{ t('cancel') }}</button>
    </div>

    <div class="search-syntax">
      <span class="mono muted">Syntax:</span>
      <button v-for="s in SYNTAX" :key="s" type="button" class="chip" @click="insertSyntax(s)">{{ s }}</button>
    </div>

    <div id="searchResults" ref="resultsEl" class="search-results" role="listbox">
      <button
        v-for="(p, i) in matches"
        :id="`sr-${p.id}`"
        :key="p.id"
        type="button"
        role="option"
        class="result-item"
        :class="{ 'is-active': i === active }"
        :aria-selected="i === active"
        :style="{ animationDelay: `${Math.min(i * 25, 150)}ms` }"
        @mousemove="active = i"
        @click="apply()"
      >
        <div class="result-main">
          <div class="result-title">
            <span class="label">{{ p.category }}</span>
            <span class="repo truncate">
              <template v-for="(part, j) in highlightParts(`${p.owner}/${p.name}`, terms)" :key="j">
                <mark v-if="part.hit">{{ part.text }}</mark><template v-else>{{ part.text }}</template>
              </template>
            </span>
          </div>
          <div class="result-sub truncate">
            <template v-for="(part, j) in highlightParts(`${p.title} — ${p.outline.replace(/`/g, '')}`, terms)" :key="j">
              <mark v-if="part.hit">{{ part.text }}</mark><template v-else>{{ part.text }}</template>
            </template>
          </div>
        </div>
        <div class="result-side">
          <span>★ {{ formatCompact(p.stars) }}</span>
          <AppIcon name="corner-down-left" />
        </div>
      </button>
      <div v-if="!matches.length" class="result-empty">{{ t('noMatch', { q: query }) }}</div>
    </div>

    <div class="search-foot mono">
      <span><kbd class="kbd">↑↓</kbd> {{ t('kbSelect') }}　<kbd class="kbd">Enter</kbd> {{ t('kbApply') }}</span>
      <span>TurnSpot Search</span>
    </div>
  </dialog>
</template>
