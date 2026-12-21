const { BizError } = require('../errors')
const { resolveBirthday, getMonthCalendarDayInfo } = require('../lunar')
const { resolveAvatar } = require('../avatar')

// 权限模型（好友系统 2026-09-19）：月历 = 我的生日 + 我的好友的生日。
// 不信任前端传参，可见 openid 由服务端 friendRelations 解析；
// 同一 userOpenid 多条历史记录 → 取 updatedAt 最新（缺失按 0）
module.exports = async function getCalendar({ db, openid, params, cloud }) {
  if (!openid) throw new BizError(40100, '无法识别身份')
  const input = params && typeof params === 'object' ? params : {}
  const year = parseInt(input.year, 10)
  const month = parseInt(input.month, 10)
  if (!(year >= 1900 && year <= 2200) || !(month >= 1 && month <= 12)) {
    throw new BizError(40000, '年月参数不合法')
  }
  const rel = await db.collection('friendRelations').where({ userOpenid: openid, status: 'accepted' }).limit(1000).get()
  const visible = [...new Set([openid, ...rel.data.map(r => r.friendOpenid).filter(Boolean)])]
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
  // 服务端按可见 openid 过滤（避免全量拉取被 1000 条默认上限截断好友生日）
  const _ = db.command
  const all = await db.collection('birthdays').where({ userOpenid: _.in(visible) }).limit(1000).get()
  const userResult = await db.collection('users').where({ openid: _.in(visible) }).limit(1000).get()
  const profileByUser = Object.fromEntries(userResult.data.map(user => [user.openid, user]))
  const latest = {}
  for (const rec of all.data) {
    if (visible.indexOf(rec.userOpenid) === -1) continue
    const prev = latest[rec.userOpenid]
    if (!prev || (rec.updatedAt || 0) > (prev.updatedAt || 0)) latest[rec.userOpenid] = rec
  }
  const marks = {}
  const skipped = []
  for (const rec of Object.values(latest)) {
    const r = resolveBirthday(rec, year)
    const profile = profileByUser[rec.userOpenid]
    const canonical = Boolean(profile && profile.profileUpdatedAt)
    const baseDisplayName = canonical
      ? profile.nickname
      : (profile && typeof profile.nickname === 'string' && profile.nickname.trim()) || rec.displayName
    const avatarValue = canonical ? profile.avatar : (profile && profile.avatar) || rec.avatar
    const avatar = await resolveAvatar(cloud, avatarValue)
    const displayName = rec.userOpenid === openid
      ? baseDisplayName
      : (remarkByFriend[rec.userOpenid] && remarkByFriend[rec.userOpenid].remark) || baseDisplayName
    if (r.skipped) {
      if (rec.lunar && rec.lunar.month === month) {
        const item = { displayName, label: r.label }
        if (avatar) item.avatar = avatar
        skipped.push(item)
      }
      continue
    }
    if (parseInt(r.date.slice(5, 7), 10) === month) {
      if (!marks[r.date]) marks[r.date] = []
      marks[r.date].push({ displayName, avatar, label: r.label })
    }
  }
  return { marks, skipped, dayInfo: getMonthCalendarDayInfo(year, month), hasMyBirthday: Boolean(latest[openid]) }
}
