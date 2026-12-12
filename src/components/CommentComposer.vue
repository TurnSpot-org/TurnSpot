<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import UserAvatar from './UserAvatar.vue'
import { useAccount } from '../composables/useAccount'
import { useI18n } from '../i18n'
import { LIMITS } from '../../shared/rules'

/** 评论 / 回复输入框：提交成功后由父组件调用 `clear()` */
const props = defineProps<{ placeholder: string; submitLabel: string; busy?: boolean; error?: string; compact?: boolean; autofocus?: boolean }>()
const emit = defineEmits<{ submit: [body: string]; cancel: [] }>()

const { t } = useI18n()
const { id, self } = useAccount()

const MAX = LIMITS.comment
const draft = ref('')
const input = ref<HTMLTextAreaElement | null>(null)
const remaining = computed(() => MAX - draft.value.length)
const canSubmit = computed(() => draft.value.trim().length > 0 && remaining.value >= 0 && !props.busy)
const modKey = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'

function submit() {
  if (canSubmit.value) emit('submit', draft.value.trim())
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    submit()
  } else if (e.key === 'Escape' && props.compact && !draft.value.trim()) {
    emit('cancel')
  }
}

onMounted(() => {
  if (props.autofocus) input.value?.focus()
})

defineExpose({ clear: () => (draft.value = '') })
</script>

<template>
  <form class="comment-composer" :class="{ 'is-compact': compact, 'has-draft': draft.trim().length > 0 }" @submit.prevent="submit">
    <UserAvatar :handle="id" :src="self?.avatarUrl ?? null" :size="compact ? 24 : 32" />
    <div class="composer-main">
      <textarea
        ref="input"
        v-model="draft"
        class="composer-input"
        :rows="compact ? 2 : 3"
        :maxlength="MAX"
        :placeholder="placeholder"
        :aria-label="placeholder"
        @keydown="onKeydown"
      />
      <p v-if="error" class="field-error" role="alert">{{ error }}</p>
      <div class="composer-foot">
        <span class="muted mono">{{ t('commentHint', { mod: modKey }) }}</span>
        <span class="composer-actions">
          <span class="mono" :class="remaining < 50 ? 'text-danger' : 'muted'">{{ remaining }}</span>
          <button v-if="compact" type="button" class="btn btn-sm" @click="emit('cancel')">{{ t('cancel') }}</button>
          <button type="submit" class="btn btn-primary" :class="{ 'btn-sm': compact }" :disabled="!canSubmit">{{ submitLabel }}</button>
        </span>
      </div>
    </div>
  </form>
</template>
