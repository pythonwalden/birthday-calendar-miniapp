export async function sendFriendRequestAndClear<T>(
  targetOpenid: string,
  send: (targetOpenid: string) => Promise<T>,
  clear: () => void,
): Promise<T> {
  const result = await send(targetOpenid)
  clear()
  return result
}

export type FriendRequestDecision = 'accept' | 'reject'

export function friendRequestDisplayName(displayName?: string): string {
  const name = typeof displayName === 'string' ? displayName.trim() : ''
  return name || '未设置昵称'
}

export function removeFriendRequest<T extends { requestId: string }>(requests: T[], requestId: string): T[] {
  return requests.filter(request => request.requestId !== requestId)
}

export async function respondToFriendRequestAndRemove<T>(
  requestId: string,
  decision: FriendRequestDecision,
  respond: (requestId: string, decision: FriendRequestDecision) => Promise<T>,
  remove: (requestId: string) => void,
): Promise<T> {
  const result = await respond(requestId, decision)
  remove(requestId)
  return result
}

export function friendRequestBadge(count: number): string {
  return count > 0 ? String(count) : ''
}
