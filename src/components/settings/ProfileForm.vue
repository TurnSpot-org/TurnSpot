<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import AppIcon from '../AppIcon.vue'
import UserAvatar from '../UserAvatar.vue'
import MarkdownEditor from '../submit/MarkdownEditor.vue'
import { useAccount } from '../../composables/useAccount'
import { useDropdown } from '../../composables/useDropdown'
import { useLeaveGuard } from '../../composables/useLeaveGuard'
import { MAX_IMAGE_MB, hasLocalImages } from '../../composables/useLocalImages'
import { useI18n } from '../../i18n'
import { cropSquare } from '../../utils/image'
import { normalizeUrl, platformOf } from '../../utils/links'
import { apiMessage } from '../../utils/apiMessage'
import { EMAIL_RE, LIMITS, MAX_SOCIALS } from '../../../shared/rules'

const emit = defineEmits<{ flash: [message: string] }>()

const { t } = useI18n()
const { id, me, saveProfile, uploadAvatar, removeAvatar: deleteAvatar } = useAccount()

// ---------- 表单 ----------
function snapshot() {
  const p = me.value!
  return {
    name: p.name,
    bio: p.bio,
    email: p.email,
    showEmail: p.showEmail,
    showFavorites: p.showFavorites,
    website: p.website,
    socials: Array.from({ length: MAX_SOCIALS }, (_, i) => p.socials[i] ?? ''),
    location: p.location,
    readme: p.readme,
  }
}
const f = reactive(snapshot())
const saved = ref(JSON.stringify(f))
const dirty = computed(() => JSON.stringify(f) !== saved.value)
useLeaveGuard(() => dirty.value)

const touched = reactive(new Set<string>())
const submitted = ref(false)
const shown = (field: string) => submitted.value || touched.has(field)
const editorError = ref('')

const errors = computed(() => ({
  email: f.email.trim() && !EMAIL_RE.test(f.email.trim()) ? t('errEmail') : '',
  website: normalizeUrl(f.website) === null ? t('errUrl') : '',
  socials: f.socials.map((s) => (normalizeUrl(s) === null ? t('errUrl') : '')),
  readme: hasLocalImages(f.readme)
    ? t('errReadmeImages')
    : f.readme.length > LIMITS.readme
      ? t('errTooLong', { n: LIMITS.readme })
      : '',
}))
const hasErrors = computed(() => {
  const e = errors.value
  return !!(e.email || e.website || e.readme || e.socials.some(Boolean))
})

const saving = ref(false)
const saveError = ref('')

async function save() {
  submitted.value = true
  saveError.value = ''
  if (hasErrors.value || saving.value) return
  f.name = f.name.trim()
  f.bio = f.bio.trim()
  f.email = f.email.trim()
  f.location = f.location.trim()
  f.website = normalizeUrl(f.website) ?? ''
  f.socials = f.socials.map((s) => normalizeUrl(s) ?? '')
  f.showEmail = f.showEmail && !!f.email
  saving.value = true
  try {
    await saveProfile({
      name: f.name,
      bio: f.bio,
      email: f.email,
      showEmail: f.showEmail,
      showFavorites: f.showFavorites,
      website: f.website,
      socials: f.socials.filter(Boolean),
      location: f.location,
      readme: f.readme,
    })
    Object.assign(f, snapshot())
    saved.value = JSON.stringify(f)
    submitted.value = false
    touched.clear()
    emit('flash', t('profileUpdated'))
  } catch (e) {
    saveError.value = apiMessage(e, t)
  } finally {
    saving.value = false
  }
}

// ---------- 头像（即时保存，同 GitHub） ----------
const avatarRoot = ref<HTMLElement | null>(null)
const avatarMenu = useDropdown(avatarRoot)
const fileEl = ref<HTMLInputElement | null>(null)
const avatarError = ref('')
const avatarBusy = ref(false)

function pickFile() {
  avatarMenu.close()
  fileEl.value?.click()
}

async function onAvatarFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!file.type.startsWith('image/')) return void (avatarError.value = t('subErrImageType'))
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) return void (avatarError.value = t('subErrImageSize', { n: MAX_IMAGE_MB }))
  avatarBusy.value = true
  try {
    let blob: Blob
    try {
      blob = await cropSquare(file)
    } catch {
      avatarError.value = t('subErrImageType')
      return
    }
    await uploadAvatar(blob)
    avatarError.value = ''
    emit('flash', t('avatarUpdated'))
  } catch (e) {
    avatarError.value = apiMessage(e, t)
  } finally {
    avatarBusy.value = false
  }
}

async function removeAvatar() {
  avatarMenu.close()
  avatarBusy.value = true
  try {
    await deleteAvatar()
    avatarError.value = ''
    emit('flash', t('avatarRemoved'))
  } catch (e) {
    avatarError.value = apiMessage(e, t)
  } finally {
    avatarBusy.value = false
  }
}
</script>

<template>
  <div class="settings-profile">
    <form class="settings-form" novalidate @submit.prevent="save">
      <div class="form-group">
        <label class="form-label" for="pf-name">{{ t('fName') }}</label>
        <input id="pf-name" v-model="f.name" class="input" :maxlength="LIMITS.name" :placeholder="id" autocomplete="nickname" />
        <p class="note">{{ t('fNameNote') }}</p>
      </div>

      <div class="form-group">
        <label class="form-label" for="pf-bio">{{ t('fBio') }}</label>
        <textarea id="pf-bio" v-model="f.bio" class="input textarea" rows="3" :maxlength="LIMITS.bio" :placeholder="t('fBioPh')" />
        <p class="note title-count mono">{{ f.bio.length }} / {{ LIMITS.bio }}</p>
      </div>

      <div class="form-group" :class="{ 'has-error': shown('email') && errors.email }">
        <label class="form-label" for="pf-email">{{ t('fEmail') }}</label>
        <input
          id="pf-email"
          v-model="f.email"
          type="email"
          class="input"
          autocomplete="email"
          placeholder="you@example.com"
          :aria-invalid="!!(shown('email') && errors.email)"
          @blur="touched.add('email')"
        />
        <p v-if="shown('email') && errors.email" class="field-error" role="alert"><AppIcon name="alert" size="sm" />{{ errors.email }}</p>
        <label class="check-row">
          <input v-model="f.showEmail" type="checkbox" :disabled="!f.email.trim()" />
          <span>{{ t('fShowEmail') }}</span>
        </label>
      </div>

      <div class="form-group">
        <span class="form-label">{{ t('fFavorites') }}</span>
        <label class="check-row">
          <input v-model="f.showFavorites" type="checkbox" />
          <span>{{ t('fShowFavorites') }}</span>
        </label>
        <p class="note">{{ t('fShowFavoritesNote') }}</p>
      </div>

      <div class="form-group" :class="{ 'has-error': shown('website') && errors.website }">
        <label class="form-label" for="pf-url">{{ t('fWebsite') }}</label>
        <input
          id="pf-url"
          v-model="f.website"
          type="url"
          inputmode="url"
          class="input"
          placeholder="https://example.com"
          :aria-invalid="!!(shown('website') && errors.website)"
          @blur="touched.add('website')"
        />
        <p v-if="shown('website') && errors.website" class="field-error" role="alert"><AppIcon name="alert" size="sm" />{{ errors.website }}</p>
      </div>

      <fieldset class="form-group social-fields">
        <legend class="form-label">{{ t('fSocials') }}</legend>
        <div v-for="(_, i) in f.socials" :key="i" class="social-field" :class="{ 'has-error': shown(`social${i}`) && errors.socials[i] }">
          <div class="input-group">
            <AppIcon name="link-2" size="sm" class="input-icon" />
            <input
              v-model="f.socials[i]"
              type="url"
              inputmode="url"
              class="input"
              :placeholder="t('fSocialPh', { n: i + 1 })"
              :aria-label="t('fSocialPh', { n: i + 1 })"
              :aria-invalid="!!(shown(`social${i}`) && errors.socials[i])"
              @blur="touched.add(`social${i}`)"
            />
            <span v-if="!errors.socials[i] && platformOf(normalizeUrl(f.socials[i]) || '')" class="social-platform">
              {{ platformOf(normalizeUrl(f.socials[i]) || '') }}
            </span>
          </div>
          <p v-if="shown(`social${i}`) && errors.socials[i]" class="field-error" role="alert"><AppIcon name="alert" size="sm" />{{ errors.socials[i] }}</p>
        </div>
      </fieldset>

      <div class="form-group">
        <label class="form-label" for="pf-loc">{{ t('fLocation') }}</label>
        <input id="pf-loc" v-model="f.location" class="input" :maxlength="LIMITS.location" autocomplete="address-level2" />
      </div>

      <div class="form-group is-wide" :class="{ 'has-error': !!(errors.readme || editorError) }">
        <span class="form-label">Profile README</span>
        <p class="note">{{ t('fReadmeNote') }}</p>
        <MarkdownEditor v-model="f.readme" @update:model-value="editorError = ''" :invalid="!!errors.readme" describedby="pf-readme-error" @error="editorError = $event" />
        <p v-if="errors.readme || editorError" id="pf-readme-error" class="field-error" role="alert"><AppIcon name="alert" size="sm" />{{ errors.readme || editorError }}</p>
      </div>

      <div class="settings-actions" :class="{ 'is-dirty': dirty }">
        <button type="submit" class="btn btn-primary" :disabled="saving">
          <AppIcon v-if="saving" name="loader" size="sm" class="spin" />{{ t('updateProfile') }}
        </button>
        <span v-if="submitted && hasErrors" class="text-danger">{{ t('errFixFields') }}</span>
        <span v-else-if="saveError" class="text-danger" role="alert">{{ saveError }}</span>
      </div>
    </form>

    <aside class="settings-avatar">
      <h2 class="form-label">{{ t('avatarTitle') }}</h2>
      <div ref="avatarRoot" class="menu-wrap avatar-editor">
        <UserAvatar :handle="id" :size="200" class="settings-avatar-img" />
        <button
          type="button"
          class="btn btn-sm avatar-edit-btn"
          aria-haspopup="menu"
          :aria-expanded="avatarMenu.open.value"
          :disabled="avatarBusy"
          @click="avatarMenu.toggle()"
        >
          <AppIcon :name="avatarBusy ? 'loader' : 'pen-tool'" size="sm" :class="{ spin: avatarBusy }" />{{ t('avatarEdit') }}
        </button>
        <Transition name="dropdown">
          <div v-if="avatarMenu.open.value" class="dropdown avatar-menu" role="menu">
            <button type="button" role="menuitem" class="dropdown-item" @click="pickFile">
              <AppIcon name="upload" size="sm" class="muted" />{{ t('avatarUpload') }}
            </button>
            <button v-if="me?.avatarUrl" type="button" role="menuitem" class="dropdown-item danger" @click="removeAvatar">
              <AppIcon name="trash" size="sm" />{{ t('avatarRemove') }}
            </button>
          </div>
        </Transition>
        <input ref="fileEl" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden @change="onAvatarFile" />
      </div>
      <p class="note">{{ t('avatarNote') }}</p>
      <p v-if="avatarError" class="field-error" role="alert"><AppIcon name="alert" size="sm" />{{ avatarError }}</p>
    </aside>
  </div>
</template>
