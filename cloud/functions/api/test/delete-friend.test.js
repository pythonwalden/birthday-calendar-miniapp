const deleteFriend = require('../handlers/deleteFriend')
const { FakeDb } = require('./helpers/fake-db')

const ME = 'oMe_openid-xxxxxxxxxxxxxxxxxx'
const F1 = 'oFriend1_openid-xxxxxxxxxxxx'

function dbWithOneFriend() {
  const db = new FakeDb()
  db.seed('users', [{ openid: ME }])
  db.seed('friendRelations', [
    { _id: 'me-to-f1', userOpenid: ME, friendOpenid: F1, status: 'accepted', remark: '我的备注' },
    { _id: 'f1-to-me', userOpenid: F1, friendOpenid: ME, status: 'accepted', remark: '对方备注' },
  ])
  return db
}

test('删除好友只移除当前用户的关系，对方关系仍保留', async () => {
  const db = dbWithOneFriend()
  await expect(deleteFriend({ db, openid: ME, params: { friendOpenid: F1 } }))
    .resolves.toEqual({ ok: true })

  const all = await db.collection('friendRelations').limit(100).get()
  expect(all.data).toEqual([
    { _id: 'f1-to-me', userOpenid: F1, friendOpenid: ME, status: 'accepted', remark: '对方备注' },
  ])
})

test('删除请求因网络重试重复到达时按幂等成功返回', async () => {
  const db = dbWithOneFriend()
  await deleteFriend({ db, openid: ME, params: { friendOpenid: F1 } })
  await expect(deleteFriend({ db, openid: ME, params: { friendOpenid: F1 } }))
    .resolves.toEqual({ ok: true })
  expect(db.store.friendRelations).toHaveLength(1)
  expect(db.store.friendRelations[0].userOpenid).toBe(F1)
})

test('重复删除或目标已不是好友时按幂等成功返回', async () => {
  const db = new FakeDb()
  db.seed('users', [{ openid: ME }])
  await expect(deleteFriend({ db, openid: ME, params: { friendOpenid: F1 } }))
    .resolves.toEqual({ ok: true })
})
