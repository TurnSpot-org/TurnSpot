<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import AppIcon from '../AppIcon.vue'
import { useI18n } from '../../i18n'
import { renderMarkdown } from '../../utils/markdown'
import { continueList, countWords, indent, insertBlock, insertLink, toggleCode, toggleLines, toggleWrap } from '../../utils/mdEdit'
import { MAX_IMAGE_MB, addLocalImage, hasLocalImages, resolveLocalImages } from '../../composables/useLocalImages'
import { readStorage, writeStorage } from '../../utils/storage'
import type { IconName } from '../../types'

/** 轻量 Markdown 编辑器：原生 textarea + 工具栏 + 与文章页一致的预览 */
const props = defineProps<{ invalid?: boolean; describedby?: string }>()
const model = defineModel<string>({ required: true })
const emit = defineEmits<{ error: [message: string] }>()

const { t, lang } = useI18n()
const el = ref<HTMLTextAreaElement | null>(null)
const fileEl = ref<HTMLInputElement | null>(null)
const tab = ref<'write' | 'preview'>('write')
const split = ref(readStorage<boolean>('ts:editor-split', false))
const dragging = ref(false)
watch(split, (v) => writeStorage('ts:editor-split', v))

const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
const mod = isMac ? '⌘' : 'Ctrl+'

const showWrite = computed(() => split.value || tab.value === 'write')
const showPreview = computed(() => split.value || tab.value === 'preview')
const html = computed(() => (showPreview.value && model.value.trim() ? resolveLocalImages(renderMarkdown(model.value, { allowLocal: true }).html) : ''))
const words = computed(() => countWords(model.value))
const wordsText = computed(() => t('mdWords', { n: new Intl.NumberFormat(lang.value).format(words.value) }))
const localImages = computed(() => hasLocalImages(model.value))

// ---------- 自动增高 ----------
function autosize() {
  const ta = el.value
  if (!ta) return
  ta.style.height = 'auto'
  ta.style.height = `${ta.scrollHeight + 2}px`
}
watch(model, () => nextTick(autosize))
watch(showWrite, (v) => v && nextTick(autosize))
onMounted(autosize)

// ---------- 工具栏 ----------
type Action = { key: string; icon: IconName; label: string; run: () => void; kbd?: string }
const withEl = (fn: (ta: HTMLTextAreaElement) => void) => () => el.value && fn(el.value)
const bold = withEl((ta) => toggleWrap(ta, '**', t('mdBold')))
const italic = withEl((ta) => toggleWrap(ta, '_', t('mdItalic')))
const code = withEl((ta) => toggleCode(ta, 'code'))
const link = withEl((ta) => insertLink(ta, t('mdLink')))

const groups = computed<Action[][]>(() => [
  [
    { key: 'h', icon: 'heading', label: t('mdHeading'), run: withEl((ta) => toggleLines(ta, 'heading')) },
    { key: 'b', icon: 'bold', label: t('mdBold'), run: bold, kbd: 'B' },
    { key: 'i', icon: 'italic', label: t('mdItalic'), run: italic, kbd: 'I' },
  ],
  [
    { key: 'q', icon: 'quote', label: t('mdQuote'), run: withEl((ta) => toggleLines(ta, 'quote')) },
    { key: 'c', icon: 'code', label: t('mdCode'), run: code, kbd: 'E' },
    { key: 'l', icon: 'link-2', label: t('mdLink'), run: link, kbd: 'K' },
  ],
  [
    { key: 'ul', icon: 'list', label: t('mdUl'), run: withEl((ta) => toggleLines(ta, 'ul')) },
    { key: 'ol', icon: 'list-ordered', label: t('mdOl'), run: withEl((ta) => toggleLines(ta, 'ol')) },
    { key: 'task', icon: 'list-checks', label: t('mdTask'), run: withEl((ta) => toggleLines(ta, 'task')) },
  ],
  [{ key: 'img', icon: 'image', label: t('mdImage'), run: () => fileEl.value?.click() }],
])
const titleOf = (a: Action) => (a.kbd ? `${a.label} (${mod}${a.kbd})` : a.label)

function onKeydown(e: KeyboardEvent) {
  const ta = el.value
  if (!ta || e.isComposing) return
  if ((isMac ? e.metaKey : e.ctrlKey) && !e.altKey && !e.shiftKey) {
    const map: Record<string, () => void> = { b: bold, i: italic, k: link, e: code }
    const fn = map[e.key.toLowerCase()]
    if (fn) {
      e.preventDefault()
      fn()
    }
    return
  }
  if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault()
    indent(ta, e.shiftKey)
  } else if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
    if (continueList(ta)) e.preventDefault()
  }
}

// ---------- 图片：粘贴 / 拖放 / 选择 ----------
function insertImages(files: Iterable<File>) {
  const ta = el.value
  if (!ta) return
  const md: string[] = []
  for (const f of files) {
    if (!f.type.startsWith('image/')) continue
    if (f.size > MAX_IMAGE_MB * 1024 * 1024) {
      emit('error', t('subErrImageSize', { n: MAX_IMAGE_MB }))
      continue
    }
    const alt = f.name.replace(/\.[^.]+$/, '').replace(/[[\]\\]/g, '') || 'image'
    md.push(`![${alt}](local:${addLocalImage(f)})`)
  }
  if (md.length) insertBlock(ta, md.join('\n'))
}

function onPaste(e: ClipboardEvent) {
  const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'))
  if (!files.length) return
  e.preventDefault()
  insertImages(files)
}

function onDragOver(e: DragEvent) {
  if (!e.dataTransfer?.types.includes('Files')) return
  e.preventDefault()
  dragging.value = true
}

function onDrop(e: DragEvent) {
  dragging.value = false
  const files = [...(e.dataTransfer?.files ?? [])]
  if (!files.length) return
  e.preventDefault()
  insertImages(files)
}

function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  insertImages(input.files ?? [])
  input.value = ''
}

function focus() {
  if (!split.value) tab.value = 'write'
  nextTick(() => el.value?.focus())
}
defineExpose({ focus })
</script>

<template>
  <div class="md-editor" :class="{ 'is-split': split, 'is-invalid': props.invalid }">
    <div class="md-head">
      <div v-if="!split" class="md-tabs" role="tablist">
        <button type="button" role="tab" class="md-tab" :aria-selected="tab === 'write'" @click="focus">{{ t('mdWrite') }}</button>
        <button type="button" role="tab" class="md-tab" :aria-selected="tab === 'preview'" @click="tab = 'preview'">{{ t('mdPreview') }}</button>
      </div>
      <div v-show="showWrite" class="md-toolbar" role="toolbar" :aria-label="t('mdHint')">
        <span v-for="(g, gi) in groups" :key="gi" class="md-group">
          <button
            v-for="a in g"
            :key="a.key"
            type="button"
            class="md-tool"
            :title="titleOf(a)"
            :aria-label="titleOf(a)"
            @mousedown.prevent
            @click="a.run()"
          >
            <AppIcon :name="a.icon" size="sm" />
          </button>
        </span>
      </div>
      <button
        type="button"
        class="md-tool md-split-toggle"
        :aria-pressed="split"
        :title="t('mdSplit')"
        :aria-label="t('mdSplit')"
        @click="split = !split"
      >
        <AppIcon name="columns" size="sm" />
      </button>
    </div>

    <div class="md-panes">
      <div
        v-show="showWrite"
        class="md-write"
        :class="{ 'is-dragging': dragging }"
        @dragover="onDragOver"
        @dragleave.self="dragging = false"
        @drop="onDrop"
      >
        <textarea
          ref="el"
          v-model="model"
          class="md-input"
          :placeholder="t('mdPlaceholder')"
          :aria-label="t('subBody')"
          :aria-invalid="props.invalid || undefined"
          :aria-describedby="describedby"
          spellcheck="false"
          @keydown="onKeydown"
          @paste="onPaste"
        />
        <span v-if="dragging" class="md-drop">{{ t('mdDrop') }}</span>
      </div>
      <div v-show="showPreview" class="md-preview" :aria-label="t('mdPreview')">
        <!-- renderMarkdown 的输出已经过白名单清洗 -->
        <div v-if="html" class="markdown-body" v-html="html" />
        <p v-else class="md-empty">{{ t('mdEmpty') }}</p>
      </div>
    </div>

    <div class="md-foot">
      <button type="button" class="md-attach" @click="fileEl?.click()">
        <AppIcon name="image" size="sm" />{{ t('mdAttach') }}
      </button>
      <span class="md-meta">
        <span v-if="localImages" class="md-warn" :title="t('mdLocalImages')"><AppIcon name="info" size="sm" /></span>
        <span>{{ wordsText }}</span>
        <slot name="status" />
      </span>
    </div>
    <input ref="fileEl" type="file" accept="image/*" multiple hidden @change="onFileChange" />
  </div>
</template>
