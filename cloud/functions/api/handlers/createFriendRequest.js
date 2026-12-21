const { BizError } = require('../errors')
const crypto = require('crypto')

const OPENID_RE = /^o[\w-]{21,31}$/

function errorCode(error) {
  const code = error && (error.code || error.errCode)
  return typeof code === 'string' || typeof code === 'number' ? code : 'unknown'
}

module.exports = async function createFriendRequest({ db, openid, params }) {
  if (!openid) throw new BizError(40100, '无法识别身份')
  const target = (params && params.friendOpenid) || ''
  if (!OPENID_RE.test(target) || target === openid) throw new BizError(40000, '好友码不合法')

  let stage = 'load-target'
  try {
    const targetUser = await db.collection('users').where({ openid: target }).limit(1).get()
    if (targetUser.data.length === 0) throw new BizError(40000, '好友码已失效')

    stage = 'check-existing-friend'
    const [requesterRelation, receiverRelation] = await Promise.all([
      db.collection('friendRelations')
        .where({ userOpenid: openid, friendOpenid: target, status: 'accepted' })
        .limit(1)
        .get(),
      db.collection('friendRelations')
        .where({ userOpenid: target, friendOpenid: openid, status: 'accepted' })
        .limit(1)
        .get()
    ])
    // A friendship is complete only when both sides still have an accepted
    // relation. After a unilateral delete, the remaining one-sided record must
    // not prevent the other user from sending a new request.
    if (requesterRelation.data.length && receiverRelation.data.length) {
      return { status: 'already-friend' }
    }

    stage = 'check-outgoing-request'
    const outgoing = await db.collection('friendRequests')
      .where({ requesterOpenid: openid, receiverOpenid: target, status: 'pending' })
      .limit(1)
      .get()
    if (outgoing.data.length) return { status: 'already-pending' }

    stage = 'check-incoming-request'
    const incoming = await db.collection('friendRequests')
      .where({ requesterOpenid: target, receiverOpenid: openid, status: 'pending' })
      .limit(1)
      .get()
    if (incoming.data.length) return { status: 'incoming-request' }

    stage = 'create-request'
    const now = Date.now()
    const requestId = `fr_${crypto.createHash('sha256').update(`${openid}\0${target}`).digest('hex')}`
    await db.collection('friendRequests').doc(requestId).set({
      data: {
        requesterOpenid: openid,
        receiverOpenid: target,
        status: 'pending',
        createdAt: now,
        updatedAt: now
      }
    })
    return { status: 'pending' }
  } catch (error) {
    if (error && error.bizCode) throw error
    console.error('[friendRequest] create failed at stage', { stage, code: errorCode(error) })
    throw error
  }
}
