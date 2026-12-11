<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch, watchEffect } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import TagIcon from '../components/TagIcon.vue'
import { useAccount } from '../composables/useAccount'
import { applyInterests } from '../composables/useTagPrefs'
import { HOME_HREF, legalHref, loginHref, useRoute, type SignupStep } from '../composables/useRoute'
import { DEFAULT_TAGS, TAG_GROUPS } from '../data/tags'
import { useI18n, type MessageKey } from '../i18n'
import { api } from '../utils/api'
import { apiMessage } from '../utils/apiMessage'
import { HANDLE_MAX, LIMITS, MAX_INTERESTS, checkHandleFormat } from '../../shared/rules'
import '../styles/auth.css'

const props = defineProps<{ step: SignupStep }>()

const { t } = useI18n()
const { query, navigate, replace } = useRoute()
const { me, ready, refresh, checkHandle, saveInterests } = useAccount()

// ---------- 第 1 步：昵称 + ID ----------
const github = ref<{ login: string; avatarUrl: string } | null>(null)
const f = reactive({ name: '', handle: '' })
const touched = reactive(new Set<'name' | 'handle'>())
const submitted = ref(false)
const busy = ref(false)
const formError = ref('')
/** 同意服务条款与隐私政策（服务端同样校验并记录） */
const agreed = ref(false)
const showAgree = computed(() => submitted.value && !agreed.value)

const callbackError = computed(() => {
  const code = query.value.get('error')
  if (code === 'handle_taken') return t('err_handle_taken_oauth')
  return code && ['oauth_denied', 'oauth_failed', 'oauth_state'].includes(code) ? t(`err_${code}` as MessageKey) : ''
})

onMounted(async () => {
  if (props.step !== 'form') return
  try {
    const s = await api<{ github: typeof github.value; draft: { name: string; handle: string } | null }>('GET', '/api/signup/state')
    github.value = s.github
    if (s.draft) Object.assign(f, s.draft)
  } catch {
    /* 后端不可用时仍可填写，提交时提示 */
  }
})

// ID 可用性：本地校验格式，再防抖查询服务端
type Check = { state: 'idle' | 'checking' | 'ok' | 'error'; message: string }
const handleCheck = ref<Check>({ state: 'idle', message: '' })
let timer = 0
let seq = 0
watch(
  () => f.handle,
  (value) => {
    window.clearTimeout(timer)
    const v = value.trim()
    const problem = checkHandleFormat(v)
    if (problem) {
      handleCheck.value = { state: problem === 'empty' ? 'idle' : 'error', message: problem === 'empty' ? '' : t(`idErr_${problem}` as MessageKey) }
      return
    }
    handleCheck.value = { state: 'checking', message: t('idChecking') }
    const id = ++seq
    timer = window.setTimeout(async () => {
      try {
        const r = await checkHandle(v)
        if (id !== seq) return
        handleCheck.value = r.available
          ? { state: 'ok', message: t('idAvailable', { id: v }) }
          : { state: 'error', message: t(`idErr_${r.reason}` as MessageKey) }
      } catch (e) {
        if (id === seq) handleCheck.value = { state: 'error', message: apiMessage(e, t) }
      }
    }, 350)
  },
)

const nameError = computed(() => (!f.name.trim() ? t('fNameRequired') : ''))
const handleError = computed(() => {
  if (!f.handle.trim()) return t('idErr_empty')
  return handleCheck.value.state === 'error' ? handleCheck.value.message : ''
})
const showName = computed(() => (submitted.value || touched.has('name')) && !!nameError.value)
const showHandle = computed(() => (submitted.value || touched.has('handle') || !!f.handle) && !!handleError.value)

async function submit() {
  submitted.value = true
  formError.value = ''
  if (nameError.value || handleError.value || !agreed.value || handleCheck.value.state === 'checking') return
  busy.value = true
  try {
    const { next } = await api<{ next: string }>('POST', '/api/signup/start', { json: { name: f.name.trim(), handle: f.handle.trim(), agree: agreed.value } })
    if (next.startsWith('/api/')) {
      window.location.href = next
      return
    }
    await refresh()
    navigate(next.slice(1))
  } catch (e) {
    formError.value = apiMessage(e, t)
    if (formError.value === t('idErr_taken')) handleCheck.value = { state: 'error', message: formError.value }
  } finally {
    busy.value = false
  }
}

async function useOtherAccount() {
  await api('POST', '/api/signup/cancel').catch(() => {})
  github.value = null
  replace('#/signup')
}

// ---------- 第 2 步：兴趣标签 ----------
const groups = TAG_GROUPS.map((g) => ({ id: g, tags: DEFAULT_TAGS.filter((tag) => tag.group === g && !tag.locked) })).filter((g) => g.tags.length)
const picked = ref<string[]>([])
const saving = ref(false)
const interestError = ref('')
watch(me, (u) => {
  if (u && !picked.value.length) picked.value = [...u.interests]
}, { immediate: true })

function togglePick(id: string) {
  const i = picked.value.indexOf(id)
  if (i >= 0) picked.value.splice(i, 1)
  else if (picked.value.length < MAX_INTERESTS) picked.value.push(id)
}

async function finish() {
  saving.value = true
  interestError.value = ''
  try {
    await saveInterests(picked.value)
    applyInterests(picked.value)
    navigate(`${HOME_HREF}?notice=welcome`)
  } catch (e) {
    interestError.value = apiMessage(e, t)
  } finally {
    saving.value = false
  }
}

// 已登录不需要再填资料；未登录不能选兴趣
watchEffect(() => {
  if (!ready.value) return
  if (props.step === 'form' && me.value) navigate(HOME_HREF)
  if (props.step === 'interests' && !me.value) navigate('#/signup')
})

const stepText = computed(() =>
  props.step === 'interests' ? t('stepLast') : t('stepOf', { n: 1, total: github.value ? 2 : 3 }),
)
</script>

<template>
  <div class="auth-page" :class="{ 'is-wide': step === 'interests' }">
    <template v-if="step === 'form'">
      <header class="auth-head">
        <p class="auth-step">{{ stepText }}</p>
        <h1>{{ t('signupTitle') }}</h1>
      </header>

      <div v-if="callbackError" class="flash flash-danger auth-flash" role="alert"><AppIcon name="alert" size="sm" />{{ callbackError }}</div>

      <div v-if="github" class="auth-github">
        <img :src="github.avatarUrl" alt="" class="auth-github-avatar" referrerpolicy="no-referrer" />
        <div class="auth-github-text">
          <span class="muted">{{ t('githubVerified') }}</span>
          <strong>@{{ github.login }}</strong>
        </div>
        <button type="button" class="link-btn" @click="useOtherAccount">{{ t('useOtherGithub') }}</button>
      </div>

      <form class="auth-box" novalidate @submit.prevent="submit">
        <div class="form-group" :class="{ 'has-error': showName }">
          <label class="form-label" for="su-name">{{ t('fName') }}<span class="req">*</span></label>
          <input
            id="su-name"
            v-model="f.name"
            class="input"
            :maxlength="LIMITS.name"
            autocomplete="nickname"
            required
            :aria-invalid="showName"
            :aria-describedby="showName ? 'su-name-error' : undefined"
            @blur="touched.add('name')"
          />
          <p v-if="showName" id="su-name-error" class="field-error auth-field-error" role="alert"><AppIcon name="alert" size="sm" />{{ nameError }}</p>
        </div>

        <div class="form-group" :class="{ 'has-error': showHandle }">
          <label class="form-label" for="su-handle">{{ t('fHandle') }}<span class="req">*</span></label>
          <input
            id="su-handle"
            v-model="f.handle"
            class="input mono"
            :maxlength="HANDLE_MAX"
            autocomplete="username"
            autocapitalize="off"
            spellcheck="false"
            required
            :aria-invalid="showHandle"
            aria-describedby="su-handle-feedback"
            @blur="touched.add('handle')"
          />
          <div id="su-handle-feedback" class="auth-feedback" aria-live="polite">
            <p v-if="showHandle" class="field-error auth-field-error" role="alert"><AppIcon name="alert" size="sm" />{{ handleError }}</p>
            <p v-else-if="handleCheck.state === 'ok'" class="note text-success"><AppIcon name="check" size="sm" />{{ handleCheck.message }}</p>
            <p v-else-if="handleCheck.state === 'checking'" class="note auth-checking"><AppIcon name="loader" size="sm" class="spin" />{{ handleCheck.message }}</p>
          </div>
        </div>

        <!-- 条款在新标签页打开，避免离开时丢失已填写的内容 -->
        <div class="form-group auth-agree" :class="{ 'has-error': showAgree }">
          <label class="check-row">
            <input v-model="agreed" type="checkbox" required :aria-invalid="showAgree" aria-describedby="su-agree-error" />
            <span>
              {{ t('agreePrefix') }}<a :href="legalHref('terms')" target="_blank" rel="noopener">{{ t('termsOfService') }}</a>{{ t('agreeAnd') }}<a :href="legalHref('privacy')" target="_blank" rel="noopener">{{ t('privacyPolicy') }}</a>{{ t('agreeSuffix') }}
            </span>
          </label>
          <p v-if="showAgree" id="su-agree-error" class="field-error auth-field-error" role="alert"><AppIcon name="alert" size="sm" />{{ t('errAgreeRequired') }}</p>
        </div>

        <p v-if="formError" class="field-error auth-field-error auth-form-error" role="alert"><AppIcon name="alert" size="sm" />{{ formError }}</p>

        <button type="submit" class="btn btn-block" :class="github ? 'btn-primary' : 'btn-github'" :disabled="busy">
          <AppIcon v-if="busy" name="loader" size="sm" class="spin" />
          {{ github ? t('createAccountBtn') : t('nextBindGithub') }}
        </button>
        <p v-if="!github" class="note auth-note">{{ t('bindNote') }}</p>
      </form>

      <p class="auth-switch">{{ t('haveAccount') }} <a :href="loginHref()">{{ t('signIn') }}</a></p>
    </template>

    <template v-else>
      <header class="auth-head">
        <p class="auth-step">{{ stepText }}</p>
        <h1>{{ t('interestsTitle') }}</h1>
        <p class="muted">{{ t('interestsNote', { n: MAX_INTERESTS }) }}</p>
      </header>

      <div class="interest-panel">
        <section v-for="g in groups" :key="g.id" class="interest-group">
          <h2>{{ t(`tagGroup_${g.id}` as MessageKey) }}</h2>
          <div class="interest-list">
            <button
              v-for="tag in g.tags"
              :key="tag.id"
              type="button"
              class="interest-chip"
              :aria-pressed="picked.includes(tag.id)"
              :disabled="!picked.includes(tag.id) && picked.length >= MAX_INTERESTS"
              @click="togglePick(tag.id)"
            >
              <TagIcon :id="tag.id" />{{ tag.id }}
            </button>
          </div>
        </section>
      </div>

      <div class="interest-actions">
        <span class="note mono">{{ t('interestsCount', { n: picked.length, max: MAX_INTERESTS }) }}</span>
        <span v-if="interestError" class="text-danger">{{ interestError }}</span>
        <a :href="`${HOME_HREF}?notice=welcome`" class="btn-link">{{ t('skip') }}</a>
        <button type="button" class="btn btn-primary" :disabled="saving" @click="finish">
          <AppIcon v-if="saving" name="loader" size="sm" class="spin" />{{ t('finish') }}
        </button>
      </div>
    </template>
  </div>
</template>
