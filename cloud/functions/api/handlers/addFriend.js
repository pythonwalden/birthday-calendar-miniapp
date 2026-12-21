const { BizError } = require('../errors')

const OPENID_RE = /^o[\w-]{21,31}$/

// Deprecated: QR scans now create a pending request. Only the receiver may
// establish relationships through respondFriendRequest after explicit approval.
module.exports = async function addFriend({ db, openid, params }) {
  if (!openid) throw new BizError(40100, '无法识别身份')
  const target = (params && params.friendOpenid) || ''
  if (!OPENID_RE.test(target)) throw new BizError(40000, '好友码不合法')
  throw new BizError(40900, '好友申请流程已更新，请升级小程序后重试')
}
