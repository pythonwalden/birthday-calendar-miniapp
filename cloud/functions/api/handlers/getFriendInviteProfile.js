const { BizError } = require('../errors')
const { resolveFriendProfile } = require('../friend-profile')

const OPENID_RE = /^o[\w-]{21,31}$/

module.exports = async function getFriendInviteProfile({ db, cloud, openid, params }) {
  if (!openid) throw new BizError(40100, '无法识别身份')
  const friendOpenid = params && params.friendOpenid
  if (!OPENID_RE.test(friendOpenid || '')) throw new BizError(40000, '好友码不合法')
  const profile = await resolveFriendProfile({ db, cloud, friendOpenid })
  if (!profile.userFound) throw new BizError(40000, '好友码已失效')
  const { displayName, avatar, maskedIdentity } = profile
  const result = { displayName, maskedIdentity }
  if (avatar) result.avatar = avatar
  return result
}
