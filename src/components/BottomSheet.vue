<script setup lang="ts">
import { ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import { useI18n } from '../i18n'

/** 底部弹出面板（小屏）：基于 <dialog>，自带焦点管理与 Esc 关闭 */
const open = defineModel<boolean>('open', { required: true })
defineProps<{ title: string }>()
const emit = defineEmits<{ reset: [] }>()
const { t } = useI18n()

const dlg = ref<HTMLDialogElement | null>(null)
const visible = ref(false)
let timer = 0

watch(open, (on) => {
  clearTimeout(timer)
  if (on) {
    dlg.value?.showModal()
    // 聚焦面板本身，避免第一个按钮出现焦点框
    dlg.value?.focus()
    requestAnimationFrame(() => (visible.value = true))
  } else {
    visible.value = false
    timer = window.setTimeout(() => dlg.value?.close(), 200)
  }
})

function onBackdrop(e: MouseEvent) {
  if (e.target === dlg.value) open.value = false
}
</script>

<template>
  <dialog ref="dlg" class="sheet" tabindex="-1" :class="{ 'is-visible': visible }" :aria-label="title" @cancel.prevent="open = false" @click="onBackdrop">
    <header class="sheet-head">
      <button type="button" class="link-btn" @click="emit('reset')">{{ t('reset') }}</button>
      <strong>{{ title }}</strong>
      <button type="button" class="btn btn-sm btn-primary" @click="open = false"><AppIcon name="check" size="sm" />{{ t('done') }}</button>
    </header>
    <div class="sheet-body">
      <slot />
    </div>
  </dialog>
</template>
