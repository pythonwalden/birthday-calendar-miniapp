const getFriends = require('../handlers/getFriends')
const submitBirthday = require('../handlers/submitBirthday')
const { FakeDb } = require('./helpers/fake-db')

const ME = 'oMe_openid-xxxxxxxxxxxxxxxxxx'
const F1 = 'oFriend1_openid-xxxxxxxxxxxx'
const F2 = 'oFriend2_openid-xxxxxxxxxxxx'
const F3 = 'oFriend3_openid-xxxxxxxxxxxx'
const L = (year, month, day, isLeap = false, leapPreference = 'ordinary') =>
  ({ year, month, day, isLeap, leapPreference })

function seededDb() {
  const db = new FakeDb()
  // 关系只在 handler 读取的一侧 seed（userOpenid=me）
  db.seed('friendRelations', [
    { userOpenid: ME, friendOpenid: F1, status: 'accepted' },
    { userOpenid: ME, friendOpenid: F2, status: 'accepted' },
    { userOpenid: ME, friendOpenid: F3, status: 'accepted' }
  ])
  db.seed('birthdays', [
    // F1：阳历 08-15
    { ownerOpenid: F1, userOpenid: F1, displayName: '阳历人', avatar: '', type: 'solar', solarDate: '1993-08-15', lunar: null, updatedAt: 100 },
    // F2：两条历史记录（旧册遗留），取 updatedAt 最新（中秋 → 2026-09-25）
    { ownerOpenid: 'oOld_openid-xxxxxxxxxxxxxxx', userOpenid: F2, displayName: '中秋人旧记录', avatar: '', type: 'solar', solarDate: '1993-01-01', lunar: null, updatedAt: 50 },
    { ownerOpenid: F2, userOpenid: F2, displayName: '中秋人', avatar: '', type: 'lunar', solarDate: null, lunar: L(1993, 8, 15), updatedAt: 200 },
    // F3：闰月 leapOnly（2025 年 skipped）
    { ownerOpenid: F3, userOpenid: F3, displayName: '闰月人', avatar: '', type: 'lunar', solarDate: null, lunar: L(2020, 4, 2, true, 'leapOnly'), updatedAt: 100 }
  ])
  return db
}

test('好友列表：输出 displayName + 今年换算日期，按日期升序', async () => {
  const r = await getFriends({ db: seededDb(), openid: ME, params: { year: 2026 } })
  expect(r.friends.length).toBe(3)
  const f1 = r.friends.find(f => f.friendOpenid === F1)
  const f2 = r.friends.find(f => f.friendOpenid === F2)
  expect(f1).toEqual({ friendOpenid: F1, displayName: '阳历人', remark: '', thisYear: { date: '2026-08-15', label: '阳历8月15日', skipped: false } })
  expect(f2.displayName).toBe('中秋人')
  expect(f2.thisYear.date).toBe('2026-09-25')
  // 排序：08-15 在 09-25 前
  expect(r.friends[0].friendOpenid).toBe(F1)
})

test('好友列表：有微信头像时返回 avatar，旧记录无头像时不报错', async () => {
  const db = new FakeDb()
  db.seed('friendRelations', [{ userOpenid: ME, friendOpenid: F1, status: 'accepted' }])
  db.seed('birthdays', [{
    ownerOpenid: F1,
    userOpenid: F1,
    displayName: '微信好友',
    avatar: 'https://wx.test/avatar.png',
    type: 'solar',
    solarDate: '1993-08-15',
    lunar: null,
  }])
  const r = await getFriends({ db, openid: ME, params: { year: 2026 } })
  expect(r.friends[0].avatar).toBe('https://wx.test/avatar.png')
})

test('好友资料变更后优先使用 users 中最新的昵称和头像，而非过期生日快照', async () => {
  const db = new FakeDb()
  db.seed('friendRelations', [{ userOpenid: ME, friendOpenid: F1, status: 'accepted' }])
  db.seed('users', [{ openid: F1, nickname: '新昵称', avatar: 'https://wx.test/new.png', profileUpdatedAt: 300 }])
  db.seed('birthdays', [{
    ownerOpenid: F1, userOpenid: F1, displayName: '旧昵称', avatar: 'https://wx.test/old.png',
    type: 'solar', solarDate: '1993-08-15', lunar: null, updatedAt: 10,
  }])

  const result = await getFriends({ db, openid: ME, params: { year: 2026 } })

  expect(result.friends[0]).toMatchObject({
    displayName: '新昵称',
    avatar: 'https://wx.test/new.png',
    thisYear: { date: '2026-08-15' },
  })
})

test('先接受无生日好友、好友之后补填资料：好友列表返回新资料和新生日', async () => {
  const db = new FakeDb()
  db.seed('friendRelations', [{ userOpenid: ME, friendOpenid: F1, status: 'accepted' }])
  db.seed('users', [{ openid: F1, invitedBy: '', nickname: '', avatar: '' }])

  const before = await getFriends({ db, openid: ME, params: { year: 2026 } })
  expect(before.friends[0]).toMatchObject({ displayName: '', thisYear: { date: null } })

  await submitBirthday({
    db,
    openid: F1,
    params: { displayName: '后来补资料的好友', avatar: '', celebrate: 'solar', birthDate: '1994-04-12' },
  })

  const after = await getFriends({ db, openid: ME, params: { year: 2026 } })
  expect(after.friends[0]).toMatchObject({
    displayName: '后来补资料的好友',
    thisYear: { date: '2026-04-12' },
  })
})

test('同人多条记录：取 updatedAt 最新', async () => {
  const r = await getFriends({ db: seededDb(), openid: ME, params: { year: 2026 } })
  const f2 = r.friends.find(f => f.friendOpenid === F2)
  expect(f2.displayName).toBe('中秋人')
  expect(f2.displayName).not.toBe('中秋人旧记录')
})

test('skipped 好友（闰月今年不过）：date 为 null，排最后', async () => {
  const r = await getFriends({ db: seededDb(), openid: ME, params: { year: 2025 } })
  const f3 = r.friends.find(f => f.friendOpenid === F3)
  expect(f3.thisYear).toEqual({ date: null, label: '闰月生日，今年不过', skipped: true })
  expect(r.friends[r.friends.length - 1].friendOpenid).toBe(F3)
})

test('未填生日的好友：占位不报错', async () => {
  const db = new FakeDb()
  db.seed('friendRelations', [{ userOpenid: ME, friendOpenid: F1, status: 'accepted' }])
  const r = await getFriends({ db, openid: ME, params: { year: 2026 } })
  expect(r.friends).toEqual([
    { friendOpenid: F1, displayName: '', remark: '', thisYear: { date: null, label: '', skipped: false } }
  ])
})

test('无好友：空列表', async () => {
  const r = await getFriends({ db: new FakeDb(), openid: ME, params: { year: 2026 } })
  expect(r.friends).toEqual([])
})

test('pending 关系不应出现在好友列表', async () => {
  const db = new FakeDb()
  db.seed('friendRelations', [{ userOpenid: ME, friendOpenid: F1, status: 'pending' }])
  const r = await getFriends({ db, openid: ME, params: { year: 2026 } })
  expect(r.friends).toEqual([])
})

test('重复关系数据不应重复展示好友', async () => {
  const db = new FakeDb()
  db.seed('friendRelations', [
    { userOpenid: ME, friendOpenid: F1, status: 'accepted' },
    { userOpenid: ME, friendOpenid: F1, status: 'accepted' }
  ])
  db.seed('birthdays', [{ ownerOpenid: F1, userOpenid: F1, displayName: '好友', avatar: '', type: 'solar', solarDate: '1993-08-15', lunar: null }])
  const r = await getFriends({ db, openid: ME, params: { year: 2026 } })
  expect(r.friends).toHaveLength(1)
})

test('未登录 → 40100；不传 year 用服务端当年', async () => {
  await expect(getFriends({ db: new FakeDb(), openid: '', params: {} }))
    .rejects.toMatchObject({ bizCode: 40100 })
  const r = await getFriends({ db: seededDb(), openid: ME, params: {} })
  expect(r.friends.length).toBe(3)
})

test('超过 100 条生日记录：不静默丢失', async () => {
  const db = new FakeDb()
  const rels = [], bds = []
  for (let i = 0; i < 150; i++) {
    const fid = `oBulk${String(i).padStart(3, '0')}_openid-xxxxxxxxxxxxx`
    rels.push({ userOpenid: ME, friendOpenid: fid, status: 'accepted' })
    bds.push({ ownerOpenid: fid, userOpenid: fid, displayName: `批量${i}`, avatar: '', type: 'solar', solarDate: '1990-03-15', lunar: null, updatedAt: 100 })
  }
  db.seed('friendRelations', rels)
  db.seed('birthdays', bds)
  const r = await getFriends({ db, openid: ME, params: { year: 2026 } })
  expect(r.friends.length).toBe(150)
})

test('总记录超 1000 但只有少量好友：好友生日不被 1000 上限截断', async () => {
  const db = new FakeDb()
  const FIDS = Array.from({ length: 10 }, (_, i) => `oFriend${i}_openid-xxxxxxxxxxxxx`)
  db.seed('friendRelations', FIDS.map(fid => ({ userOpenid: ME, friendOpenid: fid, status: 'accepted' })))
  const strangers = Array.from({ length: 1000 }, (_, i) => ({
    ownerOpenid: `oStr${i}_openid-xxxxxxxxxxxxxx`, userOpenid: `oStr${i}_openid-xxxxxxxxxxxxxx`,
    displayName: `陌生人${i}`, avatar: '', type: 'solar', solarDate: '1990-03-15', lunar: null, updatedAt: 100
  }))
  const friendBds = FIDS.map(fid => ({
    ownerOpenid: fid, userOpenid: fid, displayName: '好友', avatar: '',
    type: 'solar', solarDate: '1990-03-15', lunar: null, updatedAt: 100
  }))
  db.seed('birthdays', strangers)
  db.seed('birthdays', friendBds)
  const r = await getFriends({ db, openid: ME, params: { year: 2026 } })
  expect(r.friends.length).toBe(10)
  expect(r.friends.every(f => f.displayName === '好友')).toBe(true)
})
