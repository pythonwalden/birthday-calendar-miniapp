const { FakeDb } = require('./helpers/fake-db')
const submitBirthday = require('../handlers/submitBirthday')
const getMyBirthday = require('../handlers/getMyBirthday')
const deleteBirthday = require('../handlers/deleteBirthday')
const { resolveBirthday } = require('../lunar')

const ME = 'oMember_openid-xxxxxxxxxxxxxxxx'
const OWNER = 'oOwner_openid-xxxxxxxxxxxxxxxxx'
const OTHER = 'oOther_openid-xxxxxxxxxxxxxxxxx'

function seededDb() {
  const db = new FakeDb()
  db.seed('users', [
    { openid: ME, invitedBy: OWNER },
    { openid: OWNER, invitedBy: '' }
  ])
  return db
}

// 交互变更（2026-09-19）：统一填阳历出生日期 birthDate + 过哪种生日 celebrate（solar | lunar）。
// 过农历时由服务端把阳历出生日换算成农历出生日存储，之后每年按农历浮动换算。

test('成员提交：过阳历 → 原样存阳历', async () => {
  const db = seededDb()
  const r = await submitBirthday({ db, openid: ME, params: { displayName: '小明', celebrate: 'solar', birthDate: '1993-08-15' } })
  expect(r).toEqual({ ok: true })
  expect(db.store.birthdays[0]).toMatchObject({ ownerOpenid: OWNER, userOpenid: ME, type: 'solar', solarDate: '1993-08-15', lunar: null })
})

test('同意微信资料：保存头像和微信昵称到生日记录', async () => {
  const db = seededDb()
  await submitBirthday({
    db,
    openid: ME,
    params: {
      displayName: '微信昵称',
      avatar: 'https://wx.test/avatar.png',
      celebrate: 'solar',
      birthDate: '1993-08-15',
    },
  })
  expect(db.store.birthdays[0]).toMatchObject({ displayName: '微信昵称', avatar: 'https://wx.test/avatar.png' })
  expect(db.store.users.find(user => user.openid === ME)).toMatchObject({
    nickname: '微信昵称',
    avatar: 'https://wx.test/avatar.png',
  })
})

test('成员提交：过农历 → 阳历出生日自动换算为农历存储', async () => {
  const db = seededDb()
  await submitBirthday({ db, openid: ME, params: { displayName: '小明', celebrate: 'lunar', birthDate: '2003-04-21' } })
  expect(db.store.birthdays[0]).toMatchObject({ ownerOpenid: OWNER, userOpenid: ME, type: 'lunar', solarDate: null })
  expect(db.store.birthdays[0].lunar).toEqual({ year: 2003, month: 3, day: 20, isLeap: false, leapPreference: 'ordinary' })
})

test('过农历且出生于闰月 → isLeap=true、偏好默认 ordinary', async () => {
  const db = seededDb()
  await submitBirthday({ db, openid: ME, params: { displayName: '小明', celebrate: 'lunar', birthDate: '2020-05-23' } })
  expect(db.store.birthdays[0].lunar).toEqual({ year: 2020, month: 4, day: 1, isLeap: true, leapPreference: 'ordinary' })
})

test('幂等：重复提交更新原记录，不新增', async () => {
  const db = seededDb()
  const p = { displayName: '小明', celebrate: 'solar', birthDate: '1993-08-15' }
  await submitBirthday({ db, openid: ME, params: p })
  await submitBirthday({ db, openid: ME, params: { ...p, birthDate: '1993-08-16' } })
  expect(db.store.birthdays.length).toBe(1)
  expect(db.store.birthdays[0].solarDate).toBe('1993-08-16')
})

test('首次提交使用稳定记录 ID，重复请求不会因响应丢失产生第二条生日记录', async () => {
  const db = seededDb()
  const p = { displayName: '小明', celebrate: 'solar', birthDate: '1993-08-15' }
  await submitBirthday({ db, openid: ME, params: p })
  const firstId = db.store.birthdays[0]._id
  await submitBirthday({ db, openid: ME, params: p })

  expect(db.store.birthdays).toHaveLength(1)
  expect(db.store.birthdays[0]._id).toBe(firstId)
  expect(firstId).toMatch(/^bd_[a-f0-9]{29}$/)
})

test('非法出生日期 → 40002', async () => {
  const db = seededDb()
  await expect(submitBirthday({ db, openid: ME, params: { displayName: '小明', celebrate: 'solar', birthDate: '1993-13-40' } }))
    .rejects.toMatchObject({ bizCode: 40002 })
  await expect(submitBirthday({ db, openid: ME, params: { displayName: '小明', celebrate: 'solar', birthDate: 'bad-date' } }))
    .rejects.toMatchObject({ bizCode: 40002 })
})

test('不存在的公历日期不会被 Date 自动进位后接受', async () => {
  const db = seededDb()
  await expect(submitBirthday({ db, openid: ME, params: { displayName: '小明', celebrate: 'solar', birthDate: '2021-02-29' } }))
    .rejects.toMatchObject({ bizCode: 40002 })
  await expect(submitBirthday({ db, openid: ME, params: { displayName: '小明', celebrate: 'solar', birthDate: '2026-04-31' } }))
    .rejects.toMatchObject({ bizCode: 40002 })
})

test('非字符串表单字段返回参数错误而不是未处理异常', async () => {
  const db = seededDb()
  await expect(submitBirthday({ db, openid: ME, params: { displayName: 123, celebrate: 'solar', birthDate: '2000-01-01' } }))
    .rejects.toMatchObject({ bizCode: 40001 })
  await expect(submitBirthday({ db, openid: ME, params: { displayName: '小明', celebrate: 'solar', birthDate: {} } }))
    .rejects.toMatchObject({ bizCode: 40002 })
})

test('缺少请求体返回参数错误而不是未处理异常', async () => {
  const db = seededDb()
  await expect(submitBirthday({ db, openid: ME })).rejects.toMatchObject({ bizCode: 40001 })
})

test('celebrate 缺失 → 40004', async () => {
  const db = seededDb()
  await expect(submitBirthday({ db, openid: ME, params: { displayName: '小明', birthDate: '1993-08-15' } }))
    .rejects.toMatchObject({ bizCode: 40004 })
})

test('成员指定 userOpenid 改他人 → 40300', async () => {
  const db = seededDb()
  db.seed('users', [{ openid: OTHER, invitedBy: OWNER }])
  await expect(submitBirthday({ db, openid: ME, params: { userOpenid: OTHER, displayName: 'x', celebrate: 'solar', birthDate: '1993-08-15' } }))
    .rejects.toMatchObject({ bizCode: 40300 })
})

test('越权目标不在册 → 40300（成员对非本册用户）', async () => {
  const db = seededDb()
  db.seed('users', [{ openid: OTHER, invitedBy: ME }])
  await expect(submitBirthday({ db, openid: ME, params: { userOpenid: OTHER, displayName: 'x', celebrate: 'solar', birthDate: '1993-08-15' } }))
    .rejects.toMatchObject({ bizCode: 40300 })
})

test('displayName 为空 → 40001', async () => {
  const db = seededDb()
  await expect(submitBirthday({ db, openid: ME, params: { displayName: '  ', celebrate: 'solar', birthDate: '1993-08-15' } }))
    .rejects.toMatchObject({ bizCode: 40001 })
})

test('getMyBirthday：有则返回，无则 null', async () => {
  const db = seededDb()
  expect(await getMyBirthday({ db, openid: ME })).toBeNull()
  await submitBirthday({ db, openid: ME, params: { displayName: '小明', celebrate: 'solar', birthDate: '1993-08-15' } })
  expect((await getMyBirthday({ db, openid: ME })).displayName).toBe('小明')
})

const beijingYear = () => new Date(Date.now() + 8 * 3600 * 1000).getUTCFullYear()

test('getMyBirthday：农历记录附带 birthSolarDate（编辑页回填阳历出生日）', async () => {
  const db = seededDb()
  await submitBirthday({ db, openid: ME, params: { displayName: '小明', celebrate: 'lunar', birthDate: '2003-04-21' } })
  const rec = await getMyBirthday({ db, openid: ME })
  expect(rec.birthSolarDate).toBe('2003-04-21')
})

test('getMyBirthday：农历记录附带 thisYear，与月历同一换算口径', async () => {
  const db = seededDb()
  await submitBirthday({ db, openid: ME, params: { displayName: '小明', celebrate: 'lunar', birthDate: '2003-04-21' } })
  const rec = await getMyBirthday({ db, openid: ME })
  expect(rec.thisYear).toEqual(resolveBirthday(rec, beijingYear()))
})

test('getMyBirthday：阳历记录 thisYear 落在今年同月日', async () => {
  const db = seededDb()
  await submitBirthday({ db, openid: ME, params: { displayName: '小明', celebrate: 'solar', birthDate: '1993-08-15' } })
  const rec = await getMyBirthday({ db, openid: ME })
  expect(rec.thisYear.date).toBe(`${beijingYear()}-08-15`)
})

test('deleteBirthday：成员删自己；不能删他人', async () => {
  const db = seededDb()
  await submitBirthday({ db, openid: ME, params: { displayName: '小明', celebrate: 'solar', birthDate: '1993-08-15' } })
  expect(await deleteBirthday({ db, openid: ME, params: {} })).toEqual({ ok: true })
  expect(db.store.birthdays.length).toBe(0)
  await expect(deleteBirthday({ db, openid: ME, params: { userOpenid: OTHER } }))
    .rejects.toMatchObject({ bizCode: 40300 })
})

test('生日删除遇到网络重试时按幂等成功返回', async () => {
  const db = seededDb()
  await submitBirthday({ db, openid: ME, params: { displayName: '小明', celebrate: 'solar', birthDate: '1993-08-15' } })
  await expect(deleteBirthday({ db, openid: ME, params: {} })).resolves.toEqual({ ok: true })
  await expect(deleteBirthday({ db, openid: ME, params: {} })).resolves.toEqual({ ok: true })
  expect(db.store.birthdays).toHaveLength(0)
})
