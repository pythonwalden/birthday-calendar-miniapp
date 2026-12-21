export function friendDisplayName(remark?: string, displayName?: string): string {
  const normalizedRemark = typeof remark === 'string' ? remark.trim() : ''
  const normalizedName = typeof displayName === 'string' ? displayName.trim() : ''
  return normalizedRemark || normalizedName || '未命名好友'
}

export function friendInitial(name: string): string {
  return Array.from(friendDisplayName('', name))[0] || '未'
}

export function replaceFriendRemark<T extends { friendOpenid: string; remark?: string }>(
  friends: T[], friendOpenid: string, remark: string,
): T[] {
  return friends.map(friend => friend.friendOpenid === friendOpenid ? { ...friend, remark } : friend)
}

export function removeFriend<T extends { friendOpenid: string }>(friends: T[], friendOpenid: string): T[] {
  return friends.filter(friend => friend.friendOpenid !== friendOpenid)
}
