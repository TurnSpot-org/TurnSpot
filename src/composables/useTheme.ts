import { ref } from 'vue'
import type { ThemeMode } from '../types'

const MODES: ThemeMode[] = ['system', 'light', 'dark']
const media = window.matchMedia('(prefers-color-scheme: dark)')

// 以原始字符串存储，index.html 中的首帧脚本直接读取
function readMode(): ThemeMode {
  try {
    const v = localStorage.getItem('ts:theme')
    return MODES.includes(v as ThemeMode) ? (v as ThemeMode) : 'system'
  } catch {
    return 'system'
  }
}

const mode = ref<ThemeMode>(readMode())

function apply() {
  const dark = mode.value === 'dark' || (mode.value === 'system' && media.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

media.addEventListener('change', () => mode.value === 'system' && apply())
apply()

/** 单键循环：System → Light → Dark */
export function useTheme() {
  function cycle() {
    mode.value = MODES[(MODES.indexOf(mode.value) + 1) % MODES.length]
    try { localStorage.setItem('ts:theme', mode.value) } catch { /* ignore */ }
    apply()
  }
  function setMode(m: ThemeMode) {
    mode.value = m
    try { localStorage.setItem('ts:theme', m) } catch { /* ignore */ }
    apply()
  }
  return { mode, cycle, setMode }
}
