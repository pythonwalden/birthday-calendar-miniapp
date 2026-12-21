const { BizError } = require('../errors')
const { addAvatarToQr, loadUserAvatarBuffer } = require('../qrcode-avatar')
const crypto = require('crypto')

async function getQrMetadata({ db, openid }) {
  let user = null
  let avatar = ''
  try {
    const userResult = await db.collection('users').where({ openid }).limit(1).get()
    user = userResult.data[0] || null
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
    console.warn('[getQrcode] load qr version metadata failed:', error && error.message)
  }
  const version = crypto.createHash('sha256').update(JSON.stringify({ openid, avatar })).digest('hex').slice(0, 12)
  return { version, user }
}

// 每个微信 OpenID 对应自己的好友码；普通小程序二维码避免 getUnlimited 自带的固定平台图标。
// 扫码只暂存目标；扫描者提交申请后，由二维码主人在好友页审核。
// cloudPath 用 friend-qrcode/ 前缀，避免命中旧进册码缓存文件
module.exports = async function getQrcode({ db, cloud, openid }) {
  if (!openid) throw new BizError(40100, '无法识别身份')
  const { version, user } = await getQrMetadata({ db, openid })
  if (user && user.friendQrcodeVersion === version && typeof user.friendQrcodeFileID === 'string') {
    return { fileID: user.friendQrcodeFileID }
  }
  let res
  try {
    const path = `pages/calendar/index?scene=${encodeURIComponent(`F:${openid}`)}`
    res = await cloud.openapi.wxacode.createQRCode({
      path,
      width: 430,
    })
  } catch (e) {
    console.error('[getQrcode] createQRCode failed:', (e && (e.errCode || e.errMsg)) || e)
    throw new BizError(50010, '小程序码生成失败，请重试')
  }
  if (!res || !res.buffer || !res.buffer.length) throw new BizError(50010, '小程序码生成失败，请重试')
  let qrBuffer = Buffer.from(res.buffer)
  const avatarBuffer = await loadUserAvatarBuffer({ db, cloud, openid })
  if (avatarBuffer) {
    try {
      qrBuffer = await addAvatarToQr(qrBuffer, avatarBuffer)
    } catch (error) {
      // 头像不是二维码生成的必要条件；图片处理异常时仍上传可扫码的原码。
      console.warn('[getQrcode] compose avatar failed:', error && error.message)
    }
  }
  const up = await cloud.uploadFile({ cloudPath: `friend-qrcode/${openid}-${version}.png`, fileContent: qrBuffer })
  if (!up || !up.fileID) throw new BizError(50010, '小程序码上传失败，请重试')
  if (user && user._id) {
    try {
      await db.collection('users').doc(user._id).update({
        data: { friendQrcodeVersion: version, friendQrcodeFileID: up.fileID },
      })
    } catch (error) {
      console.warn('[getQrcode] cache generated code failed:', error && error.message)
    }
  }
  return { fileID: up.fileID }
}
