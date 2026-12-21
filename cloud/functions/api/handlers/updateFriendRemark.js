const { BizError } = require('../errors')

const OPENID_RE = /^o[\w-]{21,31}$/

function normalizeRemark(value) {
  if (typeof value !== 'string') throw new BizError(40005, '备注不合法')
  const remark = value.trim()
  if (Array.from(remark).length > 20) throw new BizError(40005, '备注最多20个字')
  return remark
}

module.exports = async function updateFriendRemark({ db, openid, params }) {
  if (!openid) throw new BizError(40100, '无法识别身份')
  const friendOpenid = params && params.friendOpenid
  if (!OPENID_RE.test(friendOpenid || '') || friendOpenid === openid) {
    throw new BizError(40000, '好友不合法')
  }
  const remark = normalizeRemark(params && params.remark)
  const q = await db.collection('friendRelations').where({
    userOpenid: openid,
    friendOpenid,
    status: 'accepted'
  }).get()
  if (q.data.length === 0) throw new BizError(40000, '好友关系不存在')
  await db.collection('friendRelations').doc(q.data[0]._id).update({ data: { remark, updatedAt: Date.now() } })
  return { ok: true, remark }
}
