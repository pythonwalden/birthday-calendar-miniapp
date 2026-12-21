const { BizError } = require('../errors')
const { resolveBirthday, lunarToSolarBirthDate } = require('../lunar')
const { beijingYear } = require('../date')
const { resolveAvatar } = require('../avatar')

module.exports = async function getMyBirthday({ db, openid, cloud }) {
  if (!openid) throw new BizError(40100, '无法识别身份')
  const uq = await db.collection('users').where({ openid }).get()
  const bookOwner = (uq.data[0] && uq.data[0].invitedBy) || openid
  const eq = await db.collection('birthdays').where({ ownerOpenid: bookOwner, userOpenid: openid }).get()
  const rec = eq.data[0] || null
  if (!rec) return null
  // 附带"出生当天对应的阳历日期"（农历记录还原出生当年阳历，编辑页统一回填阳历选择器）
  const birthSolarDate = rec.type === 'solar' ? rec.solarDate : lunarToSolarBirthDate(rec.lunar)
  // 附带"今年对应日期"（与月历同一换算口径），供前端直接展示，避免按农历填了却看不出换算结果
  const avatarFileId = typeof rec.avatar === 'string' && rec.avatar.startsWith('cloud://') ? rec.avatar : ''
  const result = { ...rec, avatar: await resolveAvatar(cloud, rec.avatar), birthSolarDate, thisYear: resolveBirthday(rec, beijingYear()) }
  if (avatarFileId) result.avatarFileId = avatarFileId
  return result
}
