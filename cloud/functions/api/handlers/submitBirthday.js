const { BizError } = require('../errors')
const { solarToLunarBirth } = require('../lunar')
const crypto = require('crypto')

const SOLAR_RE = /^\d{4}-\d{2}-\d{2}$/

function isValidSolarDate(value) {
  if (!SOLAR_RE.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year
    && date.getUTCMonth() + 1 === month
    && date.getUTCDate() === day
}

// 交互变更（2026-09-19）：统一填阳历出生日期 birthDate，celebrate 选过农历还是过阳历。
// 过农历时服务端把阳历出生日换算成农历出生日存储（闰月出生自动识别，偏好默认 ordinary），
// 之后每年按农历浮动换算；过阳历则每年固定同一天。
function validateParams(params) {
  const input = params && typeof params === 'object' ? params : {}
  const displayName = typeof input.displayName === 'string' ? input.displayName.trim() : ''
  if (!displayName) throw new BizError(40001, '请填写显示名')
  if (displayName.length > 20) throw new BizError(40001, '显示名过长')
  const avatar = typeof input.avatar === 'string' ? input.avatar.trim() : ''
  if (avatar.length > 500) throw new BizError(40001, '头像地址过长')
  const d = typeof input.birthDate === 'string' ? input.birthDate : ''
  if (!isValidSolarDate(d)) throw new BizError(40002, '出生日期不合法')
  const year = parseInt(d.slice(0, 4), 10)
  if (year < 1900 || year > 2100) throw new BizError(40002, '出生日期不合法')
  if (input.celebrate === 'solar') {
    return { displayName, avatar, type: 'solar', solarDate: d, lunar: null }
  }
  if (input.celebrate === 'lunar') {
    return { displayName, avatar, type: 'lunar', solarDate: null, lunar: solarToLunarBirth(d) }
  }
  throw new BizError(40004, '请选择过农历还是过阳历')
}

async function bookOwnerOf(db, userOpenid) {
  const uq = await db.collection('users').where({ openid: userOpenid }).get()
  if (uq.data.length === 0) throw new BizError(40401, '用户不存在，请重新进入小程序')
  return uq.data[0].invitedBy || userOpenid
}

function birthdayRecordId(ownerOpenid, userOpenid) {
  const digest = crypto.createHash('sha256')
    .update(`${ownerOpenid}:${userOpenid}`)
    .digest('hex')
    .slice(0, 29)
  return `bd_${digest}`
}

module.exports = async function submitBirthday({ db, openid, params }) {
  if (!openid) throw new BizError(40100, '无法识别身份')
  const input = params && typeof params === 'object' ? params : {}
  const data = validateParams(input)
  const targetOpenid = input.userOpenid || openid
  if (targetOpenid !== openid) {
    const myBook = await bookOwnerOf(db, openid)
    if (myBook !== openid) throw new BizError(40300, '无权修改他人信息')
  }
  const bookOwner = await bookOwnerOf(db, targetOpenid)
  if (targetOpenid !== openid && bookOwner !== openid) throw new BizError(40300, '该用户不在您的生日册中')
  const now = Date.now()
  const rec = { ...data, ownerOpenid: bookOwner, userOpenid: targetOpenid, updatedAt: now }
  const eq = await db.collection('birthdays').where({ ownerOpenid: bookOwner, userOpenid: targetOpenid }).get()
  if (eq.data.length === 0) {
    // 使用确定性文档 ID，避免首次写入成功但响应丢失时，客户端重试产生重复记录。
    await db.collection('birthdays').doc(birthdayRecordId(bookOwner, targetOpenid)).set({ data: { ...rec, createdAt: now } })
  } else {
    await db.collection('birthdays').doc(eq.data[0]._id).update({ data: rec })
  }
  const user = targetOpenid === openid
    ? await db.collection('users').where({ openid: targetOpenid }).limit(1).get()
    : { data: [] }
  if (user.data[0]) {
    await db.collection('users').doc(user.data[0]._id).update({
      data: {
        nickname: data.displayName,
        avatar: data.avatar,
        profileUpdatedAt: now,
        updatedAt: now,
      },
    })
  }
  return { ok: true }
}
