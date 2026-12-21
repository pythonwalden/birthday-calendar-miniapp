const { BizError } = require('../errors')
const crypto = require('crypto')

function makeRelation(userOpenid, friendOpenid, createdAt) {
  return { userOpenid, friendOpenid, status: 'accepted', remark: '', createdAt }
}

function relationId(userOpenid, friendOpenid) {
  const pair = `${userOpenid}\0${friendOpenid}`
  return `rel_${crypto.createHash('sha256').update(pair).digest('hex')}`
}

async function hasAcceptedRelation(db, userOpenid, friendOpenid) {
  const result = await db.collection('friendRelations')
    .where({ userOpenid, friendOpenid, status: 'accepted' })
    .limit(1)
    .get()
  return result.data.length > 0
}

module.exports = async function respondFriendRequest({ db, openid, params = {} }) {
  if (!openid) throw new BizError(40100, '无法识别身份')

  const requestId = typeof params.requestId === 'string' ? params.requestId.trim() : ''
  const decision = params.decision
  if (!requestId || !['accept', 'reject'].includes(decision)) {
    throw new BizError(40000, '好友申请参数不合法')
  }

  let stage = 'load-request'
  try {
    // Ordinary collection queries run outside the transaction. wx-server-sdk's
    // transaction collection supports document operations, not where queries.
    const loaded = await db.collection('friendRequests').where({ _id: requestId }).limit(1).get()
    const initialRequest = loaded.data[0]
    if (!initialRequest) throw new BizError(40404, '好友申请不存在或已失效')
    if (initialRequest.receiverOpenid !== openid) throw new BizError(40300, '无权处理这条好友申请')

    const targetStatus = decision === 'accept' ? 'accepted' : 'rejected'
    if (initialRequest.status === targetStatus) return { status: targetStatus }
    if (initialRequest.status !== 'pending') throw new BizError(40901, '这条好友申请已处理')

    // Preserve legacy relation documents while assigning deterministic IDs to
    // new records, so transaction retries cannot create duplicate directions.
    let hasRecipientRelation = false
    let hasRequesterRelation = false
    if (decision === 'accept') {
      ;[hasRecipientRelation, hasRequesterRelation] = await Promise.all([
        hasAcceptedRelation(db, openid, initialRequest.requesterOpenid),
        hasAcceptedRelation(db, initialRequest.requesterOpenid, openid)
      ])
    }

    return await db.runTransaction(async transaction => {
      stage = 'load-request'
      const requestResult = await transaction.collection('friendRequests').doc(requestId).get()
      const request = requestResult.data
      if (!request) throw new BizError(40404, '好友申请不存在或已失效')

      stage = 'authorize-request'
      if (request.receiverOpenid !== openid) throw new BizError(40300, '无权处理这条好友申请')

      if (request.status === targetStatus) return { status: targetStatus }
      if (request.status !== 'pending') throw new BizError(40901, '这条好友申请已处理')

      const now = Date.now()
      if (decision === 'reject') {
        stage = 'mark-rejected'
        await transaction.collection('friendRequests').doc(requestId).update({
          data: { status: 'rejected', updatedAt: now }
        })
        return { status: 'rejected' }
      }

      if (!hasRecipientRelation) {
        stage = 'create-primary-relation'
        await transaction.collection('friendRelations').doc(relationId(openid, request.requesterOpenid)).set({
          data: makeRelation(openid, request.requesterOpenid, now)
        })
      }

      if (!hasRequesterRelation) {
        stage = 'add-reciprocal-relation'
        await transaction.collection('friendRelations').doc(relationId(request.requesterOpenid, openid)).set({
          data: makeRelation(request.requesterOpenid, openid, now)
        })
      }

      stage = 'mark-accepted'
      await transaction.collection('friendRequests').doc(requestId).update({
        data: { status: 'accepted', updatedAt: now }
      })
      return { status: 'accepted' }
    })
  } catch (error) {
    if (!(error instanceof BizError)) {
      console.error('[friendRequest] respond failed at stage', {
        stage,
        code: error && error.code ? error.code : 'UNKNOWN'
      })
    }
    throw error
  }
}
