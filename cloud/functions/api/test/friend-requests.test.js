const createFriendRequest = require('../handlers/createFriendRequest')
const getFriendInviteProfile = require('../handlers/getFriendInviteProfile')
const getFriendRequests = require('../handlers/getFriendRequests')
const respondFriendRequest = require('../handlers/respondFriendRequest')
const { FakeDb } = require('./helpers/fake-db')

const ME = 'oMe_openid-xxxxxxxxxxxxxxxxxx'
const FRIEND = 'oFriend_openid-xxxxxxxxxxxx'
const OTHER = 'oOther_openid-xxxxxxxxxxxx'
const REQUEST_ID = 'request-1'

function seededUsers() {
  const db = new FakeDb()
  db.seed('users', [{ openid: ME }, { openid: FRIEND }, { openid: OTHER }])
  return db
}

function seededRequestDb() {
  const db = seededUsers()
  db.seed('friendRequests', [{
    _id: REQUEST_ID,
    requesterOpenid: ME,
    receiverOpenid: FRIEND,
    status: 'pending',
    createdAt: 1
  }])
  return db
}

test('创建申请写入 pending 记录且重复发送不重复创建', async () => {
  const db = seededUsers()
  await expect(createFriendRequest({ db, openid: ME, params: { friendOpenid: FRIEND } }))
    .resolves.toEqual({ status: 'pending' })
  await expect(createFriendRequest({ db, openid: ME, params: { friendOpenid: FRIEND } }))
    .resolves.toEqual({ status: 'already-pending' })
  expect(db.store.friendRequests).toHaveLength(1)
  expect(db.store.friendRequests[0]).toMatchObject({
    requesterOpenid: ME,
    receiverOpenid: FRIEND,
    status: 'pending'
  })
})

test('并发重复发送同一邀请仍只保留一条 pending 申请', async () => {
  const db = seededUsers()
  await Promise.all([
    createFriendRequest({ db, openid: ME, params: { friendOpenid: FRIEND } }),
    createFriendRequest({ db, openid: ME, params: { friendOpenid: FRIEND } })
  ])
  expect(db.store.friendRequests.filter(item => item.status === 'pending')).toHaveLength(1)
})

test('当前用户仍保留好友关系时不创建申请', async () => {
  const db = seededUsers()
  db.seed('friendRelations', [
    { userOpenid: ME, friendOpenid: FRIEND, status: 'accepted' },
    { userOpenid: FRIEND, friendOpenid: ME, status: 'accepted' }
  ])
  await expect(createFriendRequest({ db, openid: ME, params: { friendOpenid: FRIEND } }))
    .resolves.toEqual({ status: 'already-friend' })
  expect(db.store.friendRequests || []).toHaveLength(0)
})

test('单向删除后允许重新申请并接受以恢复双方好友关系', async () => {
  const db = seededUsers()
  db.seed('friendRelations', [{
    _id: 'friend-to-me',
    userOpenid: FRIEND,
    friendOpenid: ME,
    status: 'accepted'
  }])

  await expect(createFriendRequest({ db, openid: ME, params: { friendOpenid: FRIEND } }))
    .resolves.toEqual({ status: 'pending' })
  expect(db.store.friendRequests).toHaveLength(1)

  await expect(respondFriendRequest({
    db,
    openid: FRIEND,
    params: { requestId: db.store.friendRequests[0]._id, decision: 'accept' }
  })).resolves.toEqual({ status: 'accepted' })
  expect(db.store.friendRelations).toHaveLength(2)
  expect(db.store.friendRelations).toEqual(expect.arrayContaining([
    expect.objectContaining({ userOpenid: ME, friendOpenid: FRIEND, status: 'accepted' }),
    expect.objectContaining({ userOpenid: FRIEND, friendOpenid: ME, status: 'accepted' })
  ]))
})

test('目标用户删除后，申请人残留的单向关系不阻止重新发送申请', async () => {
  const db = seededUsers()
  // FRIEND 删除了自己看到的 FRIEND -> ME 关系；ME 侧的 ME -> FRIEND
  // 仍然存在，但 FRIEND 需要能够重新收到 ME 的待处理申请。
  db.seed('friendRelations', [{
    userOpenid: ME,
    friendOpenid: FRIEND,
    status: 'accepted'
  }])

  await expect(createFriendRequest({ db, openid: ME, params: { friendOpenid: FRIEND } }))
    .resolves.toEqual({ status: 'pending' })
  expect(db.store.friendRequests).toHaveLength(1)
})

test.each([
  ['本人', ME],
  ['非法 ID', 'not-an-openid'],
  ['不存在的用户', 'oMissing_openid-xxxxxxxxxxxx']
])('拒绝向%s发送申请且不写库', async (_label, target) => {
  const db = seededUsers()
  await expect(createFriendRequest({ db, openid: ME, params: { friendOpenid: target } }))
    .rejects.toMatchObject({ bizCode: 40000 })
  expect(db.store.friendRequests || []).toHaveLength(0)
})

test('未识别调用者不能发送申请', async () => {
  await expect(createFriendRequest({ db: seededUsers(), openid: '', params: { friendOpenid: FRIEND } }))
    .rejects.toMatchObject({ bizCode: 40100 })
})

test('对方已有发给我的申请时提示我处理，不创建反向申请', async () => {
  const db = seededUsers()
  db.seed('friendRequests', [{ requesterOpenid: FRIEND, receiverOpenid: ME, status: 'pending' }])
  await expect(createFriendRequest({ db, openid: ME, params: { friendOpenid: FRIEND } }))
    .resolves.toEqual({ status: 'incoming-request' })
  expect(db.store.friendRequests).toHaveLength(1)
  expect(db.store.friendRelations || []).toHaveLength(0)
})

test('拒绝后的旧申请不会阻止之后重新申请', async () => {
  const db = seededUsers()
  db.seed('friendRequests', [{ requesterOpenid: ME, receiverOpenid: FRIEND, status: 'rejected' }])
  await expect(createFriendRequest({ db, openid: ME, params: { friendOpenid: FRIEND } }))
    .resolves.toEqual({ status: 'pending' })
  expect(db.store.friendRequests.filter(item => item.status === 'pending')).toHaveLength(1)
})

test('邀请资料优先使用用户资料，仅返回展示名、头像和脱敏身份', async () => {
  const db = seededUsers()
  const targetUser = db.store.users.find(user => user.openid === FRIEND)
  targetUser.nickname = '阿北'
  targetUser.avatar = 'https://example.test/avatar.png'
  db.seed('birthdays', [{
    ownerOpenid: FRIEND,
    userOpenid: FRIEND,
    displayName: '生日记录名',
    avatar: 'https://example.test/birthday-avatar.png',
    solarDate: '1993-08-15',
    lunar: { year: 1993, month: 7, day: 28 }
  }])

  const result = await getFriendInviteProfile({ db, openid: ME, params: { friendOpenid: FRIEND } })
  expect(result).toMatchObject({ displayName: '阿北', avatar: 'https://example.test/avatar.png' })
  expect(Object.keys(result).sort()).toEqual(['avatar', 'displayName', 'maskedIdentity'])
  expect(JSON.stringify(result)).not.toContain(FRIEND)
  expect(JSON.stringify(result)).not.toContain('1993-08-15')
  expect(JSON.stringify(result)).not.toContain('lunar')
})

test('邀请资料在昵称为空时回退到归属生日记录，且不泄露生日日期', async () => {
  const db = new FakeDb()
  db.seed('users', [
    { openid: ME },
    { openid: FRIEND, invitedBy: OTHER, nickname: '', avatar: '' },
    { openid: OTHER }
  ])
  db.seed('birthdays', [{
    ownerOpenid: OTHER,
    userOpenid: FRIEND,
    displayName: '生日册昵称',
    avatar: 'https://example.test/profile.png',
    type: 'solar',
    solarDate: '1993-08-15',
    lunar: null
  }])

  const result = await getFriendInviteProfile({ db, openid: ME, params: { friendOpenid: FRIEND } })
  expect(result).toMatchObject({ displayName: '生日册昵称', avatar: 'https://example.test/profile.png' })
  expect(JSON.stringify(result)).not.toContain('1993-08-15')
  expect(JSON.stringify(result)).not.toContain(FRIEND)
})

test('申请人无可见资料时返回脱敏身份，不泄露 OpenID 或生日字段', async () => {
  const db = seededUsers()
  db.seed('birthdays', [{
    ownerOpenid: FRIEND,
    userOpenid: FRIEND,
    displayName: '',
    avatar: '',
    solarDate: '1993-08-15',
    lunar: { year: 1993, month: 7, day: 28 }
  }])
  const result = await getFriendRequests({ db, openid: ME })
  expect(result.requests).toEqual([])

  db.seed('friendRequests', [{
    _id: REQUEST_ID,
    requesterOpenid: FRIEND,
    receiverOpenid: ME,
    status: 'pending',
    createdAt: 1
  }])
  const inbox = await getFriendRequests({ db, openid: ME })
  expect(inbox.requests).toEqual([{
    requestId: REQUEST_ID,
    displayName: '',
    maskedIdentity: expect.any(String),
    createdAt: 1
  }])
  expect(JSON.stringify(inbox)).not.toContain(FRIEND)
  expect(JSON.stringify(inbox)).not.toContain('1993-08-15')
  expect(JSON.stringify(inbox)).not.toContain('solarDate')
  expect(JSON.stringify(inbox)).not.toContain('lunar')
})

test('收件箱只列出当前用户收到的 pending 请求且按时间倒序', async () => {
  const db = seededUsers()
  db.store.users.find(user => user.openid === FRIEND).nickname = '好友甲'
  db.store.users.find(user => user.openid === OTHER).nickname = '好友乙'
  db.seed('friendRequests', [
    { _id: 'r-old', requesterOpenid: FRIEND, receiverOpenid: ME, status: 'pending', createdAt: 1 },
    { _id: 'r-other', requesterOpenid: OTHER, receiverOpenid: OTHER, status: 'pending', createdAt: 3 },
    { _id: 'r-rejected', requesterOpenid: FRIEND, receiverOpenid: ME, status: 'rejected', createdAt: 4 },
    { _id: 'r-new', requesterOpenid: OTHER, receiverOpenid: ME, status: 'pending', createdAt: 2 }
  ])
  const result = await getFriendRequests({ db, openid: ME })
  expect(result.requests.map(request => request.requestId)).toEqual(['r-new', 'r-old'])
  expect(result.requests.map(request => request.displayName)).toEqual(['好友乙', '好友甲'])
  expect(JSON.stringify(result)).not.toContain(ME)
  expect(JSON.stringify(result)).not.toContain(OTHER)
})

test('收件箱超过 100 条时返回最新的 100 条而不是最早的 100 条', async () => {
  const db = seededUsers()
  const requests = Array.from({ length: 105 }, (_, index) => ({
    _id: `request-${index + 1}`,
    requesterOpenid: FRIEND,
    receiverOpenid: ME,
    status: 'pending',
    createdAt: index + 1
  }))
  db.seed('friendRequests', requests)
  const result = await getFriendRequests({ db, openid: ME })
  expect(result.requests).toHaveLength(100)
  expect(result.requests[0].requestId).toBe('request-105')
  expect(result.requests[result.requests.length - 1].requestId).toBe('request-6')
})

test('云头像取临时地址失败时仍可通过匿名身份处理申请', async () => {
  const db = seededUsers()
  const requester = db.store.users.find(user => user.openid === FRIEND)
  requester.avatar = 'cloud://private/avatar.png'
  const cloud = { getTempFileURL: async () => { throw new Error('storage unavailable') } }
  const warning = jest.spyOn(console, 'warn').mockImplementation(() => {})
  try {
    const profile = await getFriendInviteProfile({ db, cloud, openid: ME, params: { friendOpenid: FRIEND } })
    expect(profile.avatar).toBeUndefined()
    expect(profile.maskedIdentity).toEqual(expect.any(String))
  } finally {
    warning.mockRestore()
  }
})

test('创建申请数据库异常记录失败阶段但不记录用户身份', async () => {
  const db = seededUsers()
  const failure = new Error('database unavailable')
  failure.code = 'DB_DOWN'
  const originalCollection = db.collection.bind(db)
  db.collection = name => {
    const collection = originalCollection(name)
    if (name === 'friendRequests') {
      const doc = collection.doc.bind(collection)
      collection.doc = id => {
        const reference = doc(id)
        reference.set = async () => { throw failure }
        return reference
      }
    }
    return collection
  }
  const log = jest.spyOn(console, 'error').mockImplementation(() => {})
  try {
    await expect(createFriendRequest({ db, openid: ME, params: { friendOpenid: FRIEND } }))
      .rejects.toBe(failure)
    expect(log).toHaveBeenCalledWith('[friendRequest] create failed at stage', {
      stage: 'create-request',
      code: 'DB_DOWN'
    })
    expect(JSON.stringify(log.mock.calls)).not.toContain(ME)
    expect(JSON.stringify(log.mock.calls)).not.toContain(FRIEND)
  } finally {
    log.mockRestore()
  }
})

test('只有收件人能回应申请，越权响应不改变申请状态', async () => {
  const db = seededRequestDb()
  await expect(respondFriendRequest({
    db,
    openid: OTHER,
    params: { requestId: REQUEST_ID, decision: 'accept' }
  })).rejects.toMatchObject({ bizCode: 40300 })
  expect(db.store.friendRequests[0].status).toBe('pending')
  expect(db.store.friendRelations || []).toHaveLength(0)
})

test('拒绝申请只更新申请状态，不创建好友关系', async () => {
  const db = seededRequestDb()
  await expect(respondFriendRequest({
    db,
    openid: FRIEND,
    params: { requestId: REQUEST_ID, decision: 'reject' }
  })).resolves.toEqual({ status: 'rejected' })
  expect(db.store.friendRequests[0].status).toBe('rejected')
  expect(db.store.friendRelations || []).toHaveLength(0)
})

test('接受申请创建双方 accepted 关系并标记申请已接受', async () => {
  const db = seededRequestDb()
  await expect(respondFriendRequest({
    db,
    openid: FRIEND,
    params: { requestId: REQUEST_ID, decision: 'accept' }
  })).resolves.toEqual({ status: 'accepted' })
  expect(db.store.friendRequests[0].status).toBe('accepted')
  expect(db.store.friendRelations).toEqual(expect.arrayContaining([
    expect.objectContaining({ userOpenid: FRIEND, friendOpenid: ME, status: 'accepted' }),
    expect.objectContaining({ userOpenid: ME, friendOpenid: FRIEND, status: 'accepted' })
  ]))
  expect(db.store.friendRelations).toHaveLength(2)
})

test('接受申请只在事务内使用文档 ID 操作以兼容 wx-server-sdk 事务限制', async () => {
  const db = seededRequestDb()
  const runTransaction = db.runTransaction.bind(db)
  db.runTransaction = callback => runTransaction(transaction => {
    const collection = transaction.collection.bind(transaction)
    transaction.collection = name => {
      const reference = collection(name)
      reference.where = () => { throw new Error('where is not supported in transactions') }
      return reference
    }
    return callback(transaction)
  })
  await expect(respondFriendRequest({
    db,
    openid: FRIEND,
    params: { requestId: REQUEST_ID, decision: 'accept' }
  })).resolves.toEqual({ status: 'accepted' })
})

test('接受申请会复用已存在的单向好友关系并补齐另一侧', async () => {
  const db = seededRequestDb()
  db.seed('friendRelations', [{
    _id: 'legacy-relation',
    userOpenid: FRIEND,
    friendOpenid: ME,
    status: 'accepted',
    remark: '保留这条备注'
  }])
  await respondFriendRequest({ db, openid: FRIEND, params: { requestId: REQUEST_ID, decision: 'accept' } })
  expect(db.store.friendRelations).toHaveLength(2)
  expect(db.store.friendRelations[0].remark).toBe('保留这条备注')
  expect(db.store.friendRelations).toEqual(expect.arrayContaining([
    expect.objectContaining({ userOpenid: ME, friendOpenid: FRIEND, status: 'accepted' })
  ]))
})

test('重复接受同一申请幂等，不重复创建好友关系', async () => {
  const db = seededRequestDb()
  await respondFriendRequest({ db, openid: FRIEND, params: { requestId: REQUEST_ID, decision: 'accept' } })
  await expect(respondFriendRequest({ db, openid: FRIEND, params: { requestId: REQUEST_ID, decision: 'accept' } }))
    .resolves.toEqual({ status: 'accepted' })
  expect(db.store.friendRelations).toHaveLength(2)
})

test.each([
  ['accept', 'accepted', 'reject'],
  ['reject', 'rejected', 'accept']
])('%s 后不能被改成相反决定', async (firstDecision, storedStatus, secondDecision) => {
  const db = seededRequestDb()
  await respondFriendRequest({ db, openid: FRIEND, params: { requestId: REQUEST_ID, decision: firstDecision } })
  await expect(respondFriendRequest({ db, openid: FRIEND, params: { requestId: REQUEST_ID, decision: secondDecision } }))
    .rejects.toMatchObject({ bizCode: 40901 })
  expect(db.store.friendRequests[0].status).toBe(storedStatus)
})

test('非法回应参数或不存在申请被拒绝且不写关系', async () => {
  const db = seededRequestDb()
  await expect(respondFriendRequest({ db, openid: FRIEND, params: { requestId: REQUEST_ID, decision: 'maybe' } }))
    .rejects.toMatchObject({ bizCode: 40000 })
  await expect(respondFriendRequest({ db, openid: FRIEND, params: { requestId: 'missing', decision: 'accept' } }))
    .rejects.toMatchObject({ bizCode: 40404 })
  expect(db.store.friendRelations || []).toHaveLength(0)
})

test('第二条关系写入失败时事务回滚并记录阶段，不泄露用户身份', async () => {
  const db = seededRequestDb()
  const runTransaction = db.runTransaction.bind(db)
  db.runTransaction = callback => runTransaction(transaction => {
    const collection = transaction.collection.bind(transaction)
    let adds = 0
    transaction.collection = name => {
      const result = collection(name)
      if (name === 'friendRelations') {
        const doc = result.doc.bind(result)
        result.doc = id => {
          const reference = doc(id)
          const set = reference.set.bind(reference)
          reference.set = async value => {
          adds++
          if (adds === 2) {
            const error = new Error('second relation failed')
            error.code = 'DB_DOWN'
            throw error
          }
          return set(value)
          }
          return reference
        }
      }
      return result
    }
    return callback(transaction)
  })
  const log = jest.spyOn(console, 'error').mockImplementation(() => {})
  try {
    await expect(respondFriendRequest({ db, openid: FRIEND, params: { requestId: REQUEST_ID, decision: 'accept' } }))
      .rejects.toMatchObject({ code: 'DB_DOWN' })
    expect(db.store.friendRelations || []).toHaveLength(0)
    expect(db.store.friendRequests[0].status).toBe('pending')
    expect(log).toHaveBeenCalledWith('[friendRequest] respond failed at stage', {
      stage: 'add-reciprocal-relation',
      code: 'DB_DOWN'
    })
    expect(JSON.stringify(log.mock.calls)).not.toContain(ME)
    expect(JSON.stringify(log.mock.calls)).not.toContain(FRIEND)
  } finally {
    log.mockRestore()
  }
})

test('申请状态更新失败时事务回滚两条新关系并保留 pending', async () => {
  const db = seededRequestDb()
  const runTransaction = db.runTransaction.bind(db)
  db.runTransaction = callback => runTransaction(transaction => {
    const collection = transaction.collection.bind(transaction)
    transaction.collection = name => {
      const result = collection(name)
      if (name === 'friendRequests') {
        const doc = result.doc.bind(result)
        result.doc = id => {
          const record = doc(id)
          record.update = async () => {
            const error = new Error('status update failed')
            error.code = 'DB_DOWN'
            throw error
          }
          return record
        }
      }
      return result
    }
    return callback(transaction)
  })
  const log = jest.spyOn(console, 'error').mockImplementation(() => {})
  try {
    await expect(respondFriendRequest({ db, openid: FRIEND, params: { requestId: REQUEST_ID, decision: 'accept' } }))
      .rejects.toMatchObject({ code: 'DB_DOWN' })
    expect(db.store.friendRelations || []).toHaveLength(0)
    expect(db.store.friendRequests[0].status).toBe('pending')
    expect(log).toHaveBeenCalledWith('[friendRequest] respond failed at stage', {
      stage: 'mark-accepted',
      code: 'DB_DOWN'
    })
  } finally {
    log.mockRestore()
  }
})

test('完整流程：申请人可见处理状态，第三人不可见，拒绝后可重申并接受', async () => {
  const db = seededUsers()
  db.store.users.find(user => user.openid === ME).nickname = '申请人甲'

  await expect(createFriendRequest({ db, openid: ME, params: { friendOpenid: FRIEND } }))
    .resolves.toEqual({ status: 'pending' })
  const requestId = db.store.friendRequests[0]._id
  const recipientInbox = await getFriendRequests({ db, openid: FRIEND })
  expect(recipientInbox.requests[0]).toMatchObject({ requestId, displayName: '申请人甲' })
  expect((await getFriendRequests({ db, openid: OTHER })).requests).toEqual([])
  await expect(respondFriendRequest({ db, openid: OTHER, params: { requestId, decision: 'accept' } }))
    .rejects.toMatchObject({ bizCode: 40300 })

  await respondFriendRequest({ db, openid: FRIEND, params: { requestId, decision: 'reject' } })
  expect(db.store.friendRelations || []).toHaveLength(0)
  expect((await getFriendRequests({ db, openid: FRIEND })).requests).toEqual([])

  await expect(createFriendRequest({ db, openid: ME, params: { friendOpenid: FRIEND } }))
    .resolves.toEqual({ status: 'pending' })
  const retryId = db.store.friendRequests.find(request => request.status === 'pending')._id
  await respondFriendRequest({ db, openid: FRIEND, params: { requestId: retryId, decision: 'accept' } })
  expect(db.store.friendRelations).toEqual(expect.arrayContaining([
    expect.objectContaining({ userOpenid: ME, friendOpenid: FRIEND, status: 'accepted' }),
    expect.objectContaining({ userOpenid: FRIEND, friendOpenid: ME, status: 'accepted' })
  ]))
  expect(db.store.friendRelations).toHaveLength(2)
  expect((await getFriendRequests({ db, openid: FRIEND })).requests).toEqual([])
})
