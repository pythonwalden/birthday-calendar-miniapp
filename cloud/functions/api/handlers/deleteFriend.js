const { BizError } = require('../errors')

const OPENID_RE = /^o[\w-]{21,31}$/

// 单向删除：只删除当前用户看到的这条关系，不修改对方的好友列表。
module.exports = async function deleteFriend({ db, openid, params }) {
  if (!openid) throw new BizError(40100, '无法识别身份')
  const friendOpenid = params && params.friendOpenid
  if (!OPENID_RE.test(friendOpenid || '') || friendOpenid === openid) {
    throw new BizError(40000, '好友不合法')
  }
  const q = await db.collection('friendRelations').where({
    userOpenid: openid,
    friendOpenid,
    status: 'accepted',
  }).get()
  // The client retries transient network failures; the first request may have
  // committed even when its response was lost, so an absent relation is success.
  if (q.data.length === 0) return { ok: true }
  for (const relation of q.data) await db.collection('friendRelations').doc(relation._id).remove()
  return { ok: true }
}
