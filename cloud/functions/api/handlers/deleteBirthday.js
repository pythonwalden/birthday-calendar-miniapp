const { BizError } = require('../errors')

module.exports = async function deleteBirthday({ db, openid, params }) {
  if (!openid) throw new BizError(40100, '无法识别身份')
  const targetOpenid = (params && params.userOpenid) || openid
  const uq = await db.collection('users').where({ openid }).get()
  const bookOwner = (uq.data[0] && uq.data[0].invitedBy) || openid
  // 权限检查先于存在性检查（Ruling：越权请求即使记录不存在也必须 40300，
  // 避免向越权方泄露记录是否存在）
  if (targetOpenid !== openid && bookOwner !== openid) throw new BizError(40300, '无权删除他人记录')
  const eq = await db.collection('birthdays').where({ ownerOpenid: bookOwner, userOpenid: targetOpenid }).get()
  // A network retry may arrive after the first deletion committed but its
  // response was lost; keep deletion idempotent after authorization checks.
  if (eq.data.length === 0) return { ok: true }
  await db.collection('birthdays').doc(eq.data[0]._id).remove()
  return { ok: true }
}
