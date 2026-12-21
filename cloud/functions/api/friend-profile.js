const { resolveAvatar } = require('./avatar')

function maskedIdentity(openid) {
  const suffix = typeof openid === 'string' ? openid.slice(-4) : ''
  return suffix ? `身份尾号 ${suffix}` : '微信用户'
}

async function resolveFriendProfile({ db, cloud, friendOpenid }) {
  const userResult = await db.collection('users').where({ openid: friendOpenid }).limit(1).get()
  const user = userResult.data[0]
  let displayName = typeof (user && user.nickname) === 'string' ? user.nickname.trim() : ''
  let avatar = typeof (user && user.avatar) === 'string' ? user.avatar.trim() : ''

  if (user && (!displayName || !avatar)) {
    const ownerOpenid = user.invitedBy || friendOpenid
    const birthdayResult = await db.collection('birthdays')
      .where({ ownerOpenid, userOpenid: friendOpenid })
      .limit(100)
      .get()
    const birthday = birthdayResult.data
      .slice()
      .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))[0]
    if (!displayName && birthday && typeof birthday.displayName === 'string') {
      displayName = birthday.displayName.trim()
    }
    if (!avatar && birthday && typeof birthday.avatar === 'string') avatar = birthday.avatar.trim()
  }

  const resolvedAvatar = await resolveAvatar(cloud, avatar)
  const profile = {
    displayName,
    maskedIdentity: maskedIdentity(friendOpenid),
    userFound: Boolean(user)
  }
  if (resolvedAvatar) profile.avatar = resolvedAvatar
  return profile
}

module.exports = { resolveFriendProfile }
