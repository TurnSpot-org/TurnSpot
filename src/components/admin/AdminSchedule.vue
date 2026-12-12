<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from '../AppIcon.vue'
import { userHref } from '../../composables/useRoute'
import { useI18n } from '../../i18n'
import { api } from '../../utils/api'
import { apiMessage } from '../../utils/apiMessage'
import type { SubmissionKind } from '../../types'

type Lane = 'project' | 'post'
interface QueueItem { id: number; kind: SubmissionKind; title: string; repoUrl: string | null; reviewedAt: string | null; publishAt: string; author: string }
interface View { quotas: Record<Lane, number>; quotaMax: number; project: QueueItem[]; post: QueueItem[] }

const emit = defineEmits<{ flash: [{ kind: 'success' | 'danger'; text: string }] }>()
const { t, formatDay, formatRelative } = useI18n()

const data = ref<View | null>(null)
const error = ref('')
const form = ref<Record<Lane, number>>({ project: 6, post: 10 })

async function load() {
  error.value = ''
  try {
    apply(await api<View>('GET', '/api/admin/schedule'))
  } catch (e) {
    error.value = apiMessage(e, t)
  }
}
function apply(v: View) {
  data.value = v
  form.value = { ...v.quotas }
}
load()

// ---------- 每日额度 ----------
const valid = (n: number) => Number.isInteger(n) && n >= 1 && n <= (data.value?.quotaMax ?? 100)
const dirty = computed(() => !!data.value && (form.value.project !== data.value.quotas.project || form.value.post !== data.value.quotas.post))
const saving = ref(false)

async function save() {
  if (!valid(form.value.project) || !valid(form.value.post)) return
  saving.value = true
  try {
    apply(await api<View>('PUT', '/api/admin/schedule', { json: { ...form.value } }))
    emit('flash', { kind: 'success', text: t('schedSaved', { p: form.value.project, a: form.value.post }) })
  } catch (e) {
    emit('flash', { kind: 'danger', text: apiMessage(e, t) })
  } finally {
    saving.value = false
  }
}

// ---------- 队列：按公开日期分组 ----------
const LANES = [
  { id: 'project' as const, title: 'schedQueueProjects' as const, icon: 'repo' as const },
  { id: 'post' as const, title: 'schedQueuePosts' as const, icon: 'file-text' as const },
]
function groups(items: QueueItem[]) {
  const out: { at: string; items: QueueItem[] }[] = []
  for (const it of items) {
    const last = out[out.length - 1]
    if (last && last.at === it.publishAt) last.items.push(it)
    else out.push({ at: it.publishAt, items: [it] })
  }
  return out
}
</script>

<template>
  <div v-if="error" class="flash flash-danger admin-load-error" role="alert">
    <AppIcon name="alert" size="sm" />
    <span class="grow">{{ error }}</span>
    <button type="button" class="btn" @click="load">{{ t('retry') }}</button>
  </div>

  <template v-else-if="data">
    <section class="settings-section">
      <h3 class="settings-subhead">{{ t('schedQuotaTitle') }}</h3>
      <p class="note">{{ t('schedQuotaHint') }}</p>
      <form class="sched-form" novalidate @submit.prevent="save">
        <div class="form-group">
          <label class="form-label" for="quota-project">{{ t('schedQuotaProjects') }}</label>
          <input id="quota-project" v-model.number="form.project" type="number" class="input" min="1" :max="data.quotaMax" step="1" required :aria-invalid="!valid(form.project)" />
        </div>
        <div class="form-group">
          <label class="form-label" for="quota-post">{{ t('schedQuotaPosts') }}</label>
          <input id="quota-post" v-model.number="form.post" type="number" class="input" min="1" :max="data.quotaMax" step="1" required :aria-invalid="!valid(form.post)" />
        </div>
        <button type="submit" class="btn btn-primary" :disabled="!dirty || saving || !valid(form.project) || !valid(form.post)">{{ t('schedSave') }}</button>
      </form>
    </section>

    <section v-for="lane in LANES" :key="lane.id" class="settings-section">
      <h3 class="settings-subhead">
        {{ t(lane.title) }} <span class="count-pill mono">{{ data[lane.id].length }}</span>
      </h3>
      <p v-if="data[lane.id].length" class="note">
        {{ t('schedQueueTotal', { n: data[lane.id].length, day: formatDay(data[lane.id][data[lane.id].length - 1].publishAt) }) }}
      </p>
      <div class="box admin-list">
        <div v-if="!data[lane.id].length" class="admin-empty muted">{{ t('schedQueueEmpty') }}</div>
        <template v-for="g in groups(data[lane.id])" :key="g.at">
          <div class="sched-day">
            <AppIcon name="calendar" size="sm" class="muted" />
            <time :datetime="g.at" :title="new Date(g.at).toLocaleString()">{{ formatDay(g.at) }}</time>
            <span class="muted mono">{{ g.items.length }}/{{ data.quotas[lane.id] }}</span>
          </div>
          <div v-for="it in g.items" :key="it.id" class="admin-row">
            <AppIcon :name="lane.icon" class="muted admin-sub-icon" />
            <div class="admin-user-main">
              <strong class="truncate">{{ it.title }}</strong>
              <div class="admin-meta muted">
                <a :href="userHref(it.author)">@{{ it.author }}</a>
                <a v-if="it.repoUrl" :href="it.repoUrl" target="_blank" rel="noopener noreferrer" class="mono truncate"><AppIcon name="brand-github" size="sm" />{{ it.repoUrl.replace('https://github.com/', '') }}</a>
                <time v-if="it.reviewedAt" :datetime="it.reviewedAt" :title="new Date(it.reviewedAt).toLocaleString()">{{ t('schedApprovedAt', { time: formatRelative(it.reviewedAt) }) }}</time>
              </div>
            </div>
          </div>
        </template>
      </div>
    </section>
  </template>

  <div v-else class="box admin-list is-loading" aria-busy="true" />
</template>
