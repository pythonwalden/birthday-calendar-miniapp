const { FakeDb } = require('./helpers/fake-db')
const init = require('../handlers/init')

beforeEach(() => { process.env.OWNER_OPENID = 'oOwner_openid-xxxxxxxxxxxxxxxxx' })

test('新用户：member，创建记录，invitedBy 合法时保存', async () => {
  const db = new FakeDb()
  const r = await init({ db, openid: 'oMember_openid-xxxxxxxxxxxxxxxx', params: { invitedBy: 'oOwner_openid-xxxxxxxxxxxxxxxxx' } })
  expect(r.role).toBe('member')
  expect(r.isNew).toBe(true)
  expect(r.hasBirthday).toBe(false)
  expect(r.bookOwner).toBe('oOwner_openid-xxxxxxxxxxxxxxxxx')
  expect(db.store.users[0].invitedBy).toBe('oOwner_openid-xxxxxxxxxxxxxxxxx')
})

test('新用户：非法 invitedBy（脚本注入）存空串', async () => {
  const db = new FakeDb()
  const r = await init({ db, openid: 'oMember_openid-xxxxxxxxxxxxxxxx', params: { invitedBy: 'javascript:alert(1)' } })
  expect(r.bookOwner).toBe('oMember_openid-xxxxxxxxxxxxxxxx')
  expect(db.store.users[0].invitedBy).toBe('')
})

test('新用户：格式合法但邀请人不存在时不应伪造入册', async () => {
  const db = new FakeDb()
  const r = await init({ db, openid: 'oMember_openid-xxxxxxxxxxxxxxxx', params: { invitedBy: 'oGhost_openid-xxxxxxxxxxxxxxxx' } })
  expect(r.bookOwner).toBe('oMember_openid-xxxxxxxxxxxxxxxx')
  expect(db.store.users[0].invitedBy).toBe('')
})

test('老用户：不重复建档，返回 hasBirthday', async () => {
  const db = new FakeDb()
  db.seed('users', [{ openid: 'oMember_openid-xxxxxxxxxxxxxxxx', invitedBy: 'oOwner_openid-xxxxxxxxxxxxxxxxx' }])
  db.seed('birthdays', [{ ownerOpenid: 'oOwner_openid-xxxxxxxxxxxxxxxxx', userOpenid: 'oMember_openid-xxxxxxxxxxxxxxxx' }])
  const r = await init({ db, openid: 'oMember_openid-xxxxxxxxxxxxxxxx', params: {} })
  expect(r.isNew).toBe(false)
  expect(r.hasBirthday).toBe(true)
  expect(db.store.users.length).toBe(1)
})

test('主理人：role=owner，bookOwner=自己', async () => {
  const db = new FakeDb()
  const r = await init({ db, openid: 'oOwner_openid-xxxxxxxxxxxxxxxxx', params: {} })
  expect(r.role).toBe('owner')
  expect(r.bookOwner).toBe('oOwner_openid-xxxxxxxxxxxxxxxxx')
  expect(r).not.toHaveProperty('phoneBound')
})

test('已存在用户无需手机号授权状态也可初始化', async () => {
  const db = new FakeDb()
  db.seed('users', [{ openid: 'oMember_openid-xxxxxxxxxxxxxxxx', invitedBy: '' }])
  const r = await init({ db, openid: 'oMember_openid-xxxxxxxxxxxxxxxx', params: {} })
  expect(r).toHaveProperty('role', 'member')
  expect(r).not.toHaveProperty('phoneBound')
})

test('无 openid：40100', async () => {
  const db = new FakeDb()
  await expect(init({ db, openid: '', params: {} })).rejects.toMatchObject({ bizCode: 40100 })
})

test('初始化不把完整 OpenID 写入云函数日志', async () => {
  const log = jest.spyOn(console, 'log').mockImplementation(() => {})
  try {
    await init({ db: new FakeDb(), openid: 'oMember_openid-xxxxxxxxxxxxxxxx', params: {} })
    expect(log).not.toHaveBeenCalled()
  } finally {
    log.mockRestore()
  }
})

// review 修复：孤儿老用户（先经无 scene 路径进入）再扫真实邀请码时必须能归册
test('孤儿老用户扫码：回填 invitedBy 并归册', async () => {
  const db = new FakeDb()
  db.seed('users', [{ openid: 'oMember_openid-xxxxxxxxxxxxxxxx', invitedBy: '' }])
  const r = await init({ db, openid: 'oMember_openid-xxxxxxxxxxxxxxxx', params: { invitedBy: 'oOwner_openid-xxxxxxxxxxxxxxxxx' } })
  expect(r.bookOwner).toBe('oOwner_openid-xxxxxxxxxxxxxxxxx')
  expect(db.store.users[0].invitedBy).toBe('oOwner_openid-xxxxxxxxxxxxxxxxx')
})

test('孤儿老用户扫码：已有自册生日记录迁移到主理人册', async () => {
  const db = new FakeDb()
  db.seed('users', [{ openid: 'oMember_openid-xxxxxxxxxxxxxxxx', invitedBy: '' }])
  db.seed('birthdays', [{ ownerOpenid: 'oMember_openid-xxxxxxxxxxxxxxxx', userOpenid: 'oMember_openid-xxxxxxxxxxxxxxxx', displayName: 'x' }])
  const r = await init({ db, openid: 'oMember_openid-xxxxxxxxxxxxxxxx', params: { invitedBy: 'oOwner_openid-xxxxxxxxxxxxxxxxx' } })
  expect(r.hasBirthday).toBe(true)
  expect(db.store.birthdays[0].ownerOpenid).toBe('oOwner_openid-xxxxxxxxxxxxxxxxx')
})

test('主理人带他人 scene 进入：invitedBy 恒为空串（spec §4.1 主理人本人为空）', async () => {
  const db = new FakeDb()
  await init({ db, openid: 'oOwner_openid-xxxxxxxxxxxxxxxxx', params: { invitedBy: 'oOther_openid-xxxxxxxxxxxxxxxxx' } })
  expect(db.store.users[0].invitedBy).toBe('')
})
