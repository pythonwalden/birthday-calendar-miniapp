const addFriend = require('../handlers/addFriend')
const { FakeDb } = require('./helpers/fake-db')

const ME = 'oMe_openid-xxxxxxxxxxxxxxxxxx'
const F1 = 'oFriend1_openid-xxxxxxxxxxxx'

function dbWithUsers() {
  const db = new FakeDb()
  db.seed('users', [{ openid: ME }, { openid: F1 }])
  return db
}

test('旧 addFriend 接口被禁用，不能绕过好友申请直接建关系', async () => {
  const db = dbWithUsers()
  await expect(addFriend({ db, openid: ME, params: { friendOpenid: F1 } }))
    .rejects.toMatchObject({ bizCode: 40900 })
  expect(db.store.friendRelations || []).toHaveLength(0)
})

test('旧 addFriend 接口也拒绝自加，不产生关系', async () => {
  const db = dbWithUsers()
  await expect(addFriend({ db, openid: ME, params: { friendOpenid: ME } }))
    .rejects.toMatchObject({ bizCode: 40900 })
  expect(db.store.friendRelations || []).toHaveLength(0)
})

test('非法 openid 形态 → 40000', async () => {
  const db = dbWithUsers()
  await expect(addFriend({ db, openid: ME, params: { friendOpenid: 'bad' } }))
    .rejects.toMatchObject({ bizCode: 40000 })
  await expect(addFriend({ db, openid: ME, params: {} }))
    .rejects.toMatchObject({ bizCode: 40000 })
})

test('未登录 → 40100', async () => {
  await expect(addFriend({ db: new FakeDb(), openid: '', params: { friendOpenid: F1 } }))
    .rejects.toMatchObject({ bizCode: 40100 })
})
