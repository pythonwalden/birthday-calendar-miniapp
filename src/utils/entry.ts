import { parseScene, ParsedScene } from './scene'

export interface EntryOptions {
  query?: { scene?: string }
}

export function getEntryScene(options?: EntryOptions): ParsedScene {
  return parseScene(options?.query?.scene)
}

export function shouldHandleWarmEntry(options?: EntryOptions): boolean {
  return Boolean(getEntryScene(options).openid)
}

export function entryKey(scene: ParsedScene): string {
  return scene.openid ? `${scene.type}:${scene.openid}` : ''
}

export interface EntryDecision {
  destination: '/pages/calendar/index'
  pendingFriendOpenid: string
  redirectAfterInit: boolean
}

/** 入口只负责进入可浏览的月历；好友邀请交给用户主动接受。 */
export function resolveEntry(scene: ParsedScene): EntryDecision {
  return {
    destination: '/pages/calendar/index',
    pendingFriendOpenid: scene.type === 'friend' ? scene.openid : '',
    redirectAfterInit: Boolean(scene.openid),
  }
}

export function shouldSkipEntry(key: string, processingKey: string): boolean {
  // A successful scan is not permanently deduplicated: scanning the same
  // friend's QR code again is a valid way to retry after a unilateral delete.
  return Boolean(key) && key === processingKey
}

export function getEntryErrorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string' && message.trim()) return message
  }
  return '进入失败，请退出重试'
}
