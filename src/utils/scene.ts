const OPENID_RE = /^o[\w-]{21,31}$/

export type SceneType = 'book' | 'friend'
export interface ParsedScene { type: SceneType; openid: string }

/**
 * 解析小程序码 scene：
 * - 好友码：`F:<openid>`（2026-09-19 好友系统新增）
 * - 旧进册码：纯 openid（不再作为新入口，避免游客被隐式加入旧生日册）
 * 非法一律返回 { type:'book', openid:'' }（按无邀请处理）
 */
export function parseScene(raw: string | undefined): ParsedScene {
  const empty: ParsedScene = { type: 'book', openid: '' }
  if (!raw) return empty
  let s = raw
  try { s = decodeURIComponent(raw) } catch { return empty }
  if (s.startsWith('F:')) {
    const oid = s.slice(2)
    return OPENID_RE.test(oid) ? { type: 'friend', openid: oid } : empty
  }
  // 旧版纯 OpenID 码不再触发 invitedBy 归册；好友关系必须使用 F: 好友码和申请流程。
  return empty
}
