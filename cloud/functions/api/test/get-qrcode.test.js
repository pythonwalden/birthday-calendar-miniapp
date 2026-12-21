const getQrcode = require('../handlers/getQrcode')
const { FakeDb } = require('./helpers/fake-db')

const ME = 'oMe_openid-xxxxxxxxxxxxxxxxxx'
const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
)

function fakeCloud() {
  const calls = { createQRCode: [], getUnlimited: [], uploadFile: [] }
  return {
    calls,
    openapi: { wxacode: {
      async createQRCode(opts) { calls.createQRCode.push(opts); return { buffer: [1, 2, 3] } },
      async getUnlimited(opts) { calls.getUnlimited.push(opts); return { buffer: [1, 2, 3] } },
    } },
    async uploadFile(o) { calls.uploadFile.push(o); return { fileID: 'cloud://env.friend-qrcode/x.png' } }
  }
}

// 每个人的好友码都绑定自己的 OpenID，扫码只创建待确认的邀请。
test('生成无平台图标的个性化好友二维码：路径携带自己的申请场景', async () => {
  const cloud = fakeCloud()
  const db = new FakeDb()
  db.seed('users', [{ openid: ME }])
  const r = await getQrcode({ db, cloud, openid: ME })
  expect(r).toEqual({ fileID: 'cloud://env.friend-qrcode/x.png' })
  expect(cloud.calls.createQRCode[0]).toMatchObject({ path: `pages/calendar/index?scene=${encodeURIComponent(`F:${ME}`)}` })
  expect(cloud.calls.getUnlimited).toHaveLength(0)
  expect(cloud.calls.uploadFile[0].cloudPath).toMatch(new RegExp(`^friend-qrcode/${ME}-[a-f0-9]{12}\\.png$`))
})

test('不同微信用户生成不同的好友码场景和云端文件', async () => {
  const otherOpenid = 'oOther_openid-xxxxxxxxxxxxxxxxx'
  const firstCloud = fakeCloud()
  const secondCloud = fakeCloud()
  await getQrcode({ db: new FakeDb(), cloud: firstCloud, openid: ME })
  await getQrcode({ db: new FakeDb(), cloud: secondCloud, openid: otherOpenid })
  expect(firstCloud.calls.createQRCode[0].path).toContain(encodeURIComponent(`F:${ME}`))
  expect(secondCloud.calls.createQRCode[0].path).toContain(encodeURIComponent(`F:${otherOpenid}`))
  expect(firstCloud.calls.uploadFile[0].cloudPath).not.toBe(secondCloud.calls.uploadFile[0].cloudPath)
})

test('同一用户头像未变时复用已生成好友码，避免重复消耗生成额度', async () => {
  const cloud = fakeCloud()
  const db = new FakeDb()
  db.seed('users', [{ openid: ME, avatar: 'cloud://avatar/me.png' }])

  const first = await getQrcode({ db, cloud, openid: ME })
  const second = await getQrcode({ db, cloud, openid: ME })

  expect(first).toEqual(second)
  expect(cloud.calls.createQRCode).toHaveLength(1)
})

test('用户已有云头像时，上传的是带头像合成结果的好友码', async () => {
  const cloud = fakeCloud()
  cloud.calls.downloadFile = []
  cloud.openapi.wxacode.createQRCode = async opts => {
    cloud.calls.createQRCode.push(opts)
    return { buffer: ONE_PIXEL_PNG }
  }
  cloud.downloadFile = async opts => {
    cloud.calls.downloadFile.push(opts)
    return { fileContent: ONE_PIXEL_PNG }
  }
  const db = new FakeDb()
  db.seed('users', [{ openid: ME, avatar: 'cloud://birthday/avatar.png' }])

  await getQrcode({ db, cloud, openid: ME })

  expect(cloud.calls.downloadFile).toEqual([{ fileID: 'cloud://birthday/avatar.png' }])
  expect(cloud.calls.uploadFile[0].fileContent).not.toEqual(ONE_PIXEL_PNG)
})

test('openapi 抛错 → 50010 可重试', async () => {
  const cloud = fakeCloud()
  cloud.openapi.wxacode.createQRCode = async () => { throw new Error('api busy') }
  const db = new FakeDb()
  db.seed('users', [{ openid: ME }])
  await expect(getQrcode({ db, cloud, openid: ME })).rejects.toMatchObject({ bizCode: 50010 })
})

test('buffer 为空 → 50010', async () => {
  const cloud = fakeCloud()
  cloud.openapi.wxacode.createQRCode = async () => ({ buffer: [] })
  const db = new FakeDb()
  db.seed('users', [{ openid: ME }])
  await expect(getQrcode({ db, cloud, openid: ME })).rejects.toMatchObject({ bizCode: 50010 })
})

test('无 openid → 40100', async () => {
  await expect(getQrcode({ db: new FakeDb(), cloud: fakeCloud(), openid: '' })).rejects.toMatchObject({ bizCode: 40100 })
})
