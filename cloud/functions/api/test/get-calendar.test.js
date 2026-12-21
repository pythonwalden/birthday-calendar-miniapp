const { FakeDb } = require('./helpers/fake-db')
const getCalendar = require('../handlers/getCalendar')

const ME = 'oMe_openid-xxxxxxxxxxxxxxxxxx'
const F1 = 'oFriend1_openid-xxxxxxxxxxxx'
const F2 = 'oFriend2_openid-xxxxxxxxxxxx'
const L = (year, month, day, isLeap = false, leapPreference = 'ordinary') =>
  ({ year, month, day, isLeap, leapPreference })

// 权限模型（好友系统 2026-09-19）：月历 = 我的生日 + 我的好友的生日；
// 同册但非好友不可见（取代旧"册内互见"）
test('自己的生日：无好友也可见', async () => {
  const db = new FakeDb()
  db.seed('birthdays', [
    { ownerOpenid: ME, userOpenid: ME, displayName: '我自己', avatar: '', type: 'solar', solarDate: '2003-03-20', lunar: null }
  ])
  const r = await getCalendar({ db, openid: ME, params: { year: 2026, month: 3 } })
  expect(r.marks['2026-03-20']).toEqual([{ displayName: '我自己', avatar: '', label: '阳历3月20日' }])
  expect(r.dayInfo['2026-03-20']).toMatchObject({ lunarDay: expect.any(String) })
})

test('即使没有生日记录，月历也返回节日和农历日信息', async () => {
  const r = await getCalendar({ db: new FakeDb(), openid: ME, params: { year: 2026, month: 9 } })
  expect(r.hasMyBirthday).toBe(false)
  expect(r.dayInfo['2026-09-25']).toEqual({ lunarDay: '十五', festival: '中秋节' })
  expect(r.dayInfo['2026-09-24']).toMatchObject({ lunarDay: '十四' })
})

test('已有本人生日时，月历标记个人资料已填写', async () => {
  const db = new FakeDb()
  db.seed('birthdays', [{
    ownerOpenid: ME, userOpenid: ME, displayName: '我自己', avatar: '',
    type: 'solar', solarDate: '2003-03-20', lunar: null,
  }])
  const result = await getCalendar({ db, openid: ME, params: { year: 2026, month: 9 } })
  expect(result.hasMyBirthday).toBe(true)
})

test('好友生日可见；同册非好友不可见', async () => {
  const db = new FakeDb()
  db.seed('friendRelations', [{ userOpenid: ME, friendOpenid: F1, status: 'accepted' }])
  db.seed('birthdays', [
    { ownerOpenid: F1, userOpenid: F1, displayName: '中秋人', avatar: '', type: 'lunar', solarDate: null, lunar: L(1993, 8, 15) },
    { ownerOpenid: 'oBookOwner_openid-xxxxxxxxxx', userOpenid: F2, displayName: '同册非好友', avatar: '', type: 'solar', solarDate: '1993-08-15', lunar: null }
  ])
  const r = await getCalendar({ db, openid: ME, params: { year: 2026, month: 9 } })
  expect(r.marks['2026-09-25']).toEqual([{ displayName: '中秋人', avatar: '', label: '农历8月15日' }])
  expect(r.marks['2026-08-15']).toBeUndefined()
})

test('同一好友多条记录：取 updatedAt 最新', async () => {
  const db = new FakeDb()
  db.seed('friendRelations', [{ userOpenid: ME, friendOpenid: F1, status: 'accepted' }])
  db.seed('birthdays', [
    { ownerOpenid: 'oOld_openid-xxxxxxxxxxxxxxx', userOpenid: F1, displayName: '旧记录', avatar: '', type: 'solar', solarDate: '1993-01-01', lunar: null, updatedAt: 50 },
    { ownerOpenid: F1, userOpenid: F1, displayName: '阳历人', avatar: '', type: 'solar', solarDate: '1993-08-15', lunar: null, updatedAt: 200 }
  ])
  const r = await getCalendar({ db, openid: ME, params: { year: 2026, month: 8 } })
  expect(r.marks['2026-08-15']).toEqual([{ displayName: '阳历人', avatar: '', label: '阳历8月15日' }])
})

test('闰月 leapOnly：4 月视图 skipped，5 月不显示', async () => {
  const db = new FakeDb()
  db.seed('friendRelations', [{ userOpenid: ME, friendOpenid: F1, status: 'accepted' }])
  db.seed('birthdays', [
    { ownerOpenid: F1, userOpenid: F1, displayName: '闰月人', avatar: '', type: 'lunar', solarDate: null, lunar: L(2020, 4, 2, true, 'leapOnly') }
  ])
  const apr = await getCalendar({ db, openid: ME, params: { year: 2025, month: 4 } })
  expect(apr.skipped).toEqual([{ displayName: '闰月人', label: '闰月生日，今年不过' }])
  const may = await getCalendar({ db, openid: ME, params: { year: 2025, month: 5 } })
  expect(may.skipped).toEqual([])
})

test('同一日多位好友：合并数组', async () => {
  const db = new FakeDb()
  db.seed('friendRelations', [
    { userOpenid: ME, friendOpenid: F1, status: 'accepted' },
    { userOpenid: ME, friendOpenid: F2, status: 'accepted' }
  ])
  db.seed('birthdays', [
    { ownerOpenid: F1, userOpenid: F1, displayName: '中秋人', avatar: '', type: 'lunar', solarDate: null, lunar: L(1993, 8, 15) },
    { ownerOpenid: F2, userOpenid: F2, displayName: '另一半', avatar: '', type: 'lunar', solarDate: null, lunar: L(1990, 8, 15) }
  ])
  const r = await getCalendar({ db, openid: ME, params: { year: 2026, month: 9 } })
  expect(r.marks['2026-09-25'].length).toBe(2)
})

test('非法年月 → 40000', async () => {
  await expect(getCalendar({ db: new FakeDb(), openid: ME, params: { year: 2026, month: 13 } }))
    .rejects.toMatchObject({ bizCode: 40000 })
})

test('超过 100 条记录：全部进入月历标记，不静默丢失', async () => {
  const db = new FakeDb()
  const rels = [], bds = []
  for (let i = 0; i < 150; i++) {
    const fid = `oBulk${String(i).padStart(3, '0')}_openid-xxxxxxxxxxxxx`
    rels.push({ userOpenid: ME, friendOpenid: fid, status: 'accepted' })
    bds.push({ ownerOpenid: fid, userOpenid: fid, displayName: `批量${i}`, avatar: '', type: 'solar', solarDate: '1990-03-15', lunar: null })
  }
  db.seed('friendRelations', rels)
  db.seed('birthdays', bds)
  const r = await getCalendar({ db, openid: ME, params: { year: 2026, month: 3 } })
  expect(r.marks['2026-03-15'].length).toBe(150)
})

test('总记录超 1000 但只有少量好友：好友生日不被 1000 上限截断', async () => {
  const db = new FakeDb()
  const FIDS = Array.from({ length: 10 }, (_, i) => `oFriend${i}_openid-xxxxxxxxxxxxx`)
  db.seed('friendRelations', FIDS.map(fid => ({ userOpenid: ME, friendOpenid: fid, status: 'accepted' })))
  // 先灌入 1000 条非好友生日记录（占满全量扫描的前 1000 条）
  const strangers = Array.from({ length: 1000 }, (_, i) => ({
    ownerOpenid: `oStr${i}_openid-xxxxxxxxxxxxxx`, userOpenid: `oStr${i}_openid-xxxxxxxxxxxxxx`,
    displayName: `陌生人${i}`, avatar: '', type: 'solar', solarDate: '1990-03-15', lunar: null
  }))
  const friendBds = FIDS.map(fid => ({
    ownerOpenid: fid, userOpenid: fid, displayName: '好友', avatar: '',
    type: 'solar', solarDate: '1990-03-15', lunar: null
  }))
  db.seed('birthdays', strangers)
  db.seed('birthdays', friendBds)
  const r = await getCalendar({ db, openid: ME, params: { year: 2026, month: 3 } })
  expect(r.marks['2026-03-15'].length).toBe(10)
})
