const Jimp = require('jimp')

const AVATAR_RATIO = 0.18
const MAX_AVATAR_SIZE = 96

async function addAvatarToQr(qrBuffer, avatarBuffer) {
  if (!avatarBuffer) return qrBuffer

  const qr = await Jimp.read(qrBuffer)
  const avatar = await Jimp.read(avatarBuffer)
  const qrSize = Math.min(qr.bitmap.width, qr.bitmap.height)
  const avatarSize = Math.max(1, Math.min(MAX_AVATAR_SIZE, Math.floor(qrSize * AVATAR_RATIO)))
  const padding = Math.max(1, Math.floor(avatarSize * 0.12))
  const plateSize = avatarSize + padding * 2

  avatar.cover(avatarSize, avatarSize)
  const plate = new Jimp(plateSize, plateSize, 0xffffffff)
  plate.composite(avatar, padding, padding)
  qr.composite(
    plate,
    Math.floor((qr.bitmap.width - plateSize) / 2),
    Math.floor((qr.bitmap.height - plateSize) / 2),
  )
  return qr.getBufferAsync(Jimp.MIME_PNG)
}

async function loadUserAvatarBuffer({ db, cloud, openid }) {
  if (!db || !cloud || typeof cloud.downloadFile !== 'function') return null

  let avatar = ''
  try {
    const userResult = await db.collection('users').where({ openid }).limit(1).get()
    const user = userResult.data[0]
    avatar = typeof (user && user.avatar) === 'string' ? user.avatar.trim() : ''
    const ownerOpenid = (user && user.invitedBy) || openid

    if (!avatar) {
      const birthdayResult = await db.collection('birthdays')
        .where({ ownerOpenid, userOpenid: openid })
        .limit(100)
        .get()
      const birthday = birthdayResult.data
        .slice()
        .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))[0]
      avatar = typeof (birthday && birthday.avatar) === 'string' ? birthday.avatar.trim() : ''
    }
  } catch (error) {
    console.warn('[getQrcode] load avatar metadata failed:', error && error.message)
    return null
  }

  if (!avatar.startsWith('cloud://')) return null
  try {
    const result = await cloud.downloadFile({ fileID: avatar })
    const buffer = result && (result.fileContent || result.buffer)
    return buffer ? Buffer.from(buffer) : null
  } catch (error) {
    console.warn('[getQrcode] download avatar failed:', error && error.message)
    return null
  }
}

module.exports = { addAvatarToQr, loadUserAvatarBuffer }
