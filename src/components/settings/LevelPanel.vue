<script setup lang="ts">
import { computed, onMounted } from 'vue'
import AppIcon from '../AppIcon.vue'
import LevelBadge from '../LevelBadge.vue'
import { LEVELS, XP_REWARDS, type XpKind } from '../../../shared/rules'
import { useAccount } from '../../composables/useAccount'
import { useI18n } from '../../i18n'

const { t, formatCompact } = useI18n()
const { me, level, xpToday, loadXp } = useAccount()
onMounted(loadXp)

const xp = computed(() => me.value?.xp ?? 0)
const next = computed(() => LEVELS[level.value + 1])
const progress = computed(() => {
  if (!next.value) return 100
  const base = LEVELS[level.value].xp
  return Math.round(((xp.value - base) / (next.value.xp - base)) * 100)
})

const KINDS = Object.keys(XP_REWARDS) as XpKind[]

function perk(i: number) {
  const months = LEVELS[i].cooldownMonths
  if (months === null) return t('levelPerkBase')
  return i === 1 ? t('levelPerkSubmit', { n: months }) : t('levelPerkCooldown', { n: months })
}
</script>

<template>
  <div class="level-panel">
    <section class="settings-section level-summary box">
      <div class="level-summary-head">
        <LevelBadge :xp="xp" class="level-badge-lg" />
        <strong class="level-xp">{{ t('xpAmount', { n: formatCompact(xp) }) }}</strong>
      </div>
      <div
        class="level-progress"
        role="progressbar"
        :aria-valuenow="progress"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-label="t('level')"
      >
        <span :style="{ width: `${progress}%` }" />
      </div>
      <p class="muted">
        {{ next ? t('xpToNext', { xp: next.xp - xp, n: level + 1 }) : t('xpMaxLevel') }}
      </p>
    </section>

    <section class="settings-section">
      <h3 class="settings-subhead">{{ t('xpToday') }}</h3>
      <ul class="box xp-tasks">
        <li v-for="k in KINDS" :key="k" :class="{ 'is-done': xpToday.includes(k) }">
          <AppIcon :name="xpToday.includes(k) ? 'check-circle' : 'clock'" size="sm" class="xp-task-icon" />
          <span class="grow">{{ t(`xpKind_${k}`) }}</span>
          <span class="mono xp-task-amount">+{{ XP_REWARDS[k] }}</span>
        </li>
      </ul>
      <p class="note">{{ t('xpTodayNote') }}</p>
    </section>

    <section class="settings-section">
      <h3 class="settings-subhead">{{ t('levelPerks') }}</h3>
      <table class="box level-table">
        <thead>
          <tr>
            <th scope="col">{{ t('level') }}</th>
            <th scope="col">{{ t('levelColXp') }}</th>
            <th scope="col">{{ t('levelColPerks') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(l, i) in LEVELS" :key="i" :class="{ 'is-current': i === level }">
            <td><LevelBadge :xp="l.xp" /></td>
            <td class="mono">{{ l.xp }}</td>
            <td>{{ perk(i) }}</td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>
