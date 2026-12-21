const { BizError } = require('../errors')

const OPENID_RE = /^o[\w-]{21,31}$/

module.exports = async function init({ db, openid, params }) {
  if (!openid) throw new BizError(40100, '无法识别身份')
  const ownerOpenid = process.env.OWNER_OPENID || ''
  const role = openid === ownerOpenid ? 'owner' : 'member'
  const q = await db.collection('users').where({ openid }).get()
  let user
  let isNew = false
  const raw = params && params.invitedBy
  // 合法邀请：openid 形态、非本人、主理人本人恒为空（spec §4.1）
  let validInvite = typeof raw === 'string' && OPENID_RE.test(raw) && raw !== openid && openid !== ownerOpenid
  // 旧版纯 OpenID 邀请码容易被伪造；主理人 ID 可由配置直接确认，其他邀请人必须已建档。
  if (validInvite && raw !== ownerOpenid) {
    const inviter = await db.collection('users').where({ openid: raw }).get()
    validInvite = inviter.data.length > 0
  }
  if (q.data.length === 0) {
    isNew = true
    const invitedBy = validInvite ? raw : ''
    const add = await db.collection('users').add({
      data: { openid, invitedBy, nickname: '', avatar: '', createdAt: Date.now(), updatedAt: Date.now() }
    })
    user = { _id: add._id, invitedBy }
  } else {
    user = q.data[0]
    // 孤儿回填（review 修复）：先经无 scene 路径进入的用户，再扫真实邀请码时归入主理人册，
    // 并把已提交的自册生日记录一并迁移，避免"以为已参加、主理人看不到"的静默失效
    if (!user.invitedBy && validInvite) {
      await db.collection('users').doc(user._id).update({ data: { invitedBy: raw, updatedAt: Date.now() } })
      user.invitedBy = raw
      const selfRec = await db.collection('birthdays').where({ ownerOpenid: openid, userOpenid: openid }).get()
      for (const rec of selfRec.data) {
        await db.collection('birthdays').doc(rec._id).update({ data: { ownerOpenid: raw, updatedAt: Date.now() } })
      }
    }
  }
  const bookOwner = user.invitedBy || openid
  const bq = await db.collection('birthdays').where({ ownerOpenid: bookOwner, userOpenid: openid }).get()
  return { role, isNew, hasBirthday: bq.data.length > 0, bookOwner }
}
