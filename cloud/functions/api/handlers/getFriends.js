const { BizError } = require('../errors')
const { resolveBirthday } = require('../lunar')
const { beijingYear } = require('../date')
const { resolveAvatar } = require('../avatar')

// 好友列表（2026-09-19 好友系统）：我 + 好友的今年生日，与月历同口径换算。
// 同一 userOpenid 可能有多条历史册记录 → 取 updatedAt 最新（缺失按 0）
module.exports = async function getFriends({ db, openid, params, cloud }) {
  if (!openid) throw new BizError(40100, '无法识别身份')
  const year = Number.parseInt(params && params.year, 10)
  const y = year >= 1900 && year <= 2200 ? year : beijingYear()
  const rel = await db.collection('friendRelations').where({ userOpenid: openid, status: 'accepted' }).limit(1000).get()
  const friendIds = [...new Set(rel.data.map(r => r.friendOpenid).filter(Boolean))]
  if (friendIds.length === 0) return { friends: [] }
  const remarkByFriend = {}
  for (const relation of rel.data) {
    if (!relation.friendOpenid) continue
    const previous = remarkByFriend[relation.friendOpenid]
    if (!previous || (relation.updatedAt || 0) >= previous.updatedAt) {
      remarkByFriend[relation.friendOpenid] = {
        remark: typeof relation.remark === 'string' ? relation.remark : '',
        updatedAt: relation.updatedAt || 0
      }
    }
  }
  // 服务端按好友 openid 过滤（避免全量拉取被 1000 条默认上限截断好友生日）
  const _ = db.command
  const all = await db.collection('birthdays').where({ userOpenid: _.in(friendIds) }).limit(1000).get()
  const userResult = await db.collection('users').where({ openid: _.in(friendIds) }).limit(1000).get()
  const profileByFriend = Object.fromEntries(userResult.data.map(user => [user.openid, user]))
  const latest = {}
  for (const rec of all.data) {
    if (friendIds.indexOf(rec.userOpenid) === -1) continue
    const prev = latest[rec.userOpenid]
    if (!prev || (rec.updatedAt || 0) > (prev.updatedAt || 0)) latest[rec.userOpenid] = rec
  }
  const friends = await Promise.all(friendIds.map(async id => {
    const rec = latest[id]
    const profile = profileByFriend[id]
    const canonical = Boolean(profile && profile.profileUpdatedAt)
    const displayName = canonical
      ? profile.nickname
      : (profile && typeof profile.nickname === 'string' && profile.nickname.trim()) || (rec && rec.displayName) || ''
    const avatarValue = canonical ? profile.avatar : (profile && profile.avatar) || (rec && rec.avatar) || ''
    const remark = remarkByFriend[id] ? remarkByFriend[id].remark : ''
    if (!rec) {
      const friend = { friendOpenid: id, displayName, remark, thisYear: { date: null, label: '', skipped: false } }
      const avatar = await resolveAvatar(cloud, avatarValue)
      if (avatar) friend.avatar = avatar
      return friend
    }
    const r = resolveBirthday(rec, y)
    const friend = {
      friendOpenid: id,
      displayName,
      remark,
      thisYear: r.skipped
        ? { date: null, label: r.label, skipped: true }
        : { date: r.date, label: r.label, skipped: false }
    }
    // 旧生日记录可能没有头像字段；有用户头像时才向前端附带，保持旧接口形状兼容。
    const avatar = await resolveAvatar(cloud, avatarValue)
    if (avatar) friend.avatar = avatar
    return friend
  }))
  // 排序：有今年日期的升序在前，skipped/未填排最后
  friends.sort((a, b) => {
    const da = a.thisYear.date, dbd = b.thisYear.date
    if (da && dbd) return da < dbd ? -1 : da > dbd ? 1 : 0
    if (da) return -1
    if (dbd) return 1
    return 0
  })
  return { friends }
}
