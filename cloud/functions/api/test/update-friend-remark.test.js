const { FakeDb } = require('./helpers/fake-db')
const updateFriendRemark = require('../handlers/updateFriendRemark')
const getFriends = require('../handlers/getFriends')
const getCalendar = require('../handlers/getCalendar')

const ME = 'oMe_openid-xxxxxxxxxxxxxxxxxx'
const FRIEND = 'oFriend_openid-xxxxxxxxxxxxx'

function dbWithAcceptedFriend(me, friend, remark) {
  const db = new FakeDb()
  db.seed('users', [{ openid: me }])
  const relation = { userOpenid: me, friendOpenid: friend, status: 'accepted' }
  if (remark !== undefined) relation.remark = remark
  db.seed('friendRelations', [relation])
  return db
}

test('关系已建立后可以保存备注，备注只属于当前用户', async () => {
  const db = new FakeDb()
  db.seed('users', [{ openid: ME }, { openid: FRIEND }])
  db.seed('friendRelations', [
    { userOpenid: ME, friendOpenid: FRIEND, status: 'accepted', remark: '' },
    { userOpenid: FRIEND, friendOpenid: ME, status: 'accepted', remark: '' }
  ])
  await updateFriendRemark({ db, openid: ME, params: { friendOpenid: FRIEND, remark: '北哥' } })
  const r = await db.collection('friendRelations').where({ userOpenid: ME, friendOpenid: FRIEND }).get()
  const theirs = await db.collection('friendRelations').where({ userOpenid: FRIEND, friendOpenid: ME }).get()
  expect(r.data[0].remark).toBe('北哥')
  expect(theirs.data[0].remark).toBe('')
})

test('备注保存会裁剪首尾空白，超过20个Unicode字符失败', async () => {
  const db = dbWithAcceptedFriend(ME, FRIEND)
  await expect(updateFriendRemark({ db, openid: ME, params: { friendOpenid: FRIEND, remark: '  北哥  ' } }))
    .resolves.toEqual({ ok: true, remark: '北哥' })
  await expect(updateFriendRemark({ db, openid: ME, params: { friendOpenid: FRIEND, remark: '一'.repeat(21) } }))
    .rejects.toMatchObject({ bizCode: 40005 })
})

test('清空备注成功，并且只修改当前用户这一侧关系', async () => {
  const db = new FakeDb()
  db.seed('users', [{ openid: ME }, { openid: FRIEND }])
  db.seed('friendRelations', [
    { userOpenid: ME, friendOpenid: FRIEND, status: 'accepted', remark: '北哥' },
    { userOpenid: FRIEND, friendOpenid: ME, status: 'accepted', remark: '我的朋友' }
  ])
  await expect(updateFriendRemark({ db, openid: ME, params: { friendOpenid: FRIEND, remark: '' } }))
    .resolves.toEqual({ ok: true, remark: '' })
  const mine = await db.collection('friendRelations').where({ userOpenid: ME, friendOpenid: FRIEND }).get()
  const theirs = await db.collection('friendRelations').where({ userOpenid: FRIEND, friendOpenid: ME }).get()
  expect(mine.data[0].remark).toBe('')
  expect(theirs.data[0].remark).toBe('我的朋友')
})

test('非法好友、非好友和未登录不能修改备注', async () => {
  const db = dbWithAcceptedFriend(ME, FRIEND)
  await expect(updateFriendRemark({ db, openid: ME, params: { friendOpenid: 'bad', remark: '北哥' } }))
    .rejects.toMatchObject({ bizCode: 40000 })
  await expect(updateFriendRemark({ db, openid: ME, params: { friendOpenid: 'oOther_openid-xxxxxxxxxxxx', remark: '北哥' } }))
    .rejects.toMatchObject({ bizCode: 40000 })
  await expect(updateFriendRemark({ db, openid: '', params: { friendOpenid: FRIEND, remark: '北哥' } }))
    .rejects.toMatchObject({ bizCode: 40100 })
})

test('好友列表返回当前用户自己的备注，旧关系缺少备注时回退为空字符串', async () => {
  const db = dbWithAcceptedFriend(ME, FRIEND)
  db.seed('birthdays', [{
    ownerOpenid: FRIEND, userOpenid: FRIEND, displayName: '好友原名', avatar: '',
    type: 'solar', solarDate: '2000-09-10', lunar: null
  }])
  const r = await getFriends({ db, openid: ME, params: { year: 2026 } })
  expect(r.friends[0].remark).toBe('')
})

test('好友列表返回已经设置的非空备注', async () => {
  const db = dbWithAcceptedFriend(ME, FRIEND, '北哥')
  db.seed('birthdays', [{
    ownerOpenid: FRIEND, userOpenid: FRIEND, displayName: '好友原名', avatar: '',
    type: 'solar', solarDate: '2000-09-10', lunar: null
  }])
  const r = await getFriends({ db, openid: ME, params: { year: 2026 } })
  expect(r.friends[0].remark).toBe('北哥')
})

test('好友月历使用我的备注，但我的生日仍使用我的原名', async () => {
  const db = dbWithAcceptedFriend(ME, FRIEND, '北哥')
  db.seed('birthdays', [
    { ownerOpenid: ME, userOpenid: ME, displayName: '我的原名', avatar: '', type: 'solar', solarDate: '2000-09-09', lunar: null },
    { ownerOpenid: FRIEND, userOpenid: FRIEND, displayName: '好友原名', avatar: '', type: 'solar', solarDate: '2000-09-10', lunar: null }
  ])
  const r = await getCalendar({ db, openid: ME, params: { year: 2026, month: 9 } })
  expect(Object.values(r.marks).flat().map(x => x.displayName)).toEqual(expect.arrayContaining(['北哥', '我的原名']))
})
