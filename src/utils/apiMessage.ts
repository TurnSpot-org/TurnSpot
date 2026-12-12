import type { MessageKey } from '../i18n'
import { ApiError } from './api'

/** 接口错误 → 提示文案 */
export function apiMessage(e: unknown, t: (key: MessageKey) => string): string {
  if (!(e instanceof ApiError)) return t('errGeneric')
  switch (e.code) {
    case 'network':
      return t('errNetwork')
    case 'rate_limited':
      return t('errRateLimited')
    case 'unauthorized':
      return t('signInRequired')
    case 'handle_taken':
      return t('idErr_taken')
    case 'handle_same':
      return t('idErr_same')
    case 'too_large':
      return t('errTooLarge')
    case 'unsupported_media':
      return t('subErrImageType')
    case 'level_required':
      return t('subErrLevel')
    case 'repo_not_found':
      return t('subErrNotFound')
    case 'repo_owner':
    case 'repo_org_member':
      return t('subErrOwnerServer')
    case 'repo_pending':
      return t('subErrSubmitted')
    case 'repo_cooldown':
      return t('subErrCooldownSoon')
    case 'github_unavailable':
      return t('subErrGithubDown')
    case 'conflict':
      return t('errConflict')
    default:
      return t('errGeneric')
  }
}
