const { FakeDb } = require('./helpers/fake-db')
const submitBirthday = require('../handlers/submitBirthday')
const deleteBirthday = require('../handlers/deleteBirthday')
const createFriendRequest = require('../handlers/createFriendRequest')
const deleteFriend = require('../handlers/deleteFriend')
const updateFriendRemark = require('../handlers/updateFriendRemark')
const getQrcode = require('../handlers/getQrcode')

const ME = 'oMe_openid-xxxxxxxxxxxxxxxxxx'
const FRIEND = 'oFriend_openid-xxxxxxxxxxxxx'

const birthdayParams = { displayName: '小明', celebrate: 'solar', birthDate: '1993-08-15' }

function baseDb() {
  const db = new FakeDb()
  db.seed('users', [{ openid: ME, invitedBy: '' }, { openid: FRIEND, invitedBy: '' }])
  db.seed('friendRelations', [{ userOpenid: ME, friendOpenid: FRIEND, status: 'accepted' }])
  db.seed('birthdays', [{ ownerOpenid: ME, userOpenid: ME, displayName: '小明', type: 'solar', solarDate: '1993-08-15', lunar: null }])
  return db
}

const fakeCloud = {
  openapi: { wxacode: { async createQRCode() { return { buffer: [1] } } } },
  async uploadFile() { return { fileID: 'cloud://env.qr/x.png' } },
}

test.each([
  ['保存生日', () => submitBirthday({ db: baseDb(), openid: ME, params: birthdayParams })],
  ['删除生日', () => deleteBirthday({ db: baseDb(), openid: ME, params: {} })],
  ['发送好友申请', () => createFriendRequest({ db: baseDb(), openid: ME, params: { friendOpenid: FRIEND } })],
  ['删除好友', () => deleteFriend({ db: baseDb(), openid: ME, params: { friendOpenid: FRIEND } })],
  ['修改好友备注', () => updateFriendRemark({ db: baseDb(), openid: ME, params: { friendOpenid: FRIEND, remark: '同学' } })],
  ['生成好友码', () => getQrcode({ db: baseDb(), cloud: fakeCloud, openid: ME })],
])('仅凭微信身份即可%s', async (_name, action) => {
  await expect(action()).resolves.toBeDefined()
})
