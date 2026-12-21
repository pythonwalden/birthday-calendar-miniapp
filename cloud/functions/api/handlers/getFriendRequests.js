const { BizError } = require('../errors')
const { resolveFriendProfile } = require('../friend-profile')

module.exports = async function getFriendRequests({ db, cloud, openid }) {
  if (!openid) throw new BizError(40100, '无法识别身份')
  const result = await db.collection('friendRequests')
    .where({ receiverOpenid: openid, status: 'pending' })
    .orderBy('createdAt', 'desc')
    .limit(100)
    .get()
  const requests = await Promise.all(result.data.map(async request => {
      const profile = await resolveFriendProfile({ db, cloud, friendOpenid: request.requesterOpenid })
      const item = {
        requestId: request._id,
        displayName: profile.displayName,
        maskedIdentity: profile.maskedIdentity,
        createdAt: Number(request.createdAt || 0)
      }
      if (profile.avatar) item.avatar = profile.avatar
      return item
    }))
  return { requests }
}
