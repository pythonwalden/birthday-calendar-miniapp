import {
  friendRequestBadge,
  friendRequestDisplayName,
  removeFriendRequest,
  respondToFriendRequestAndRemove,
  sendFriendRequestAndClear,
} from './friend-request'

test('成功发送好友申请后清理扫码目标并返回服务结果', async () => {
  const clear = jest.fn()
  const result = await sendFriendRequestAndClear(
    'friend-id',
    async target => ({ status: 'pending', target }),
    clear,
  )
  expect(result).toEqual({ status: 'pending', target: 'friend-id' })
  expect(clear).toHaveBeenCalledTimes(1)
})

test('发送申请失败时保留本机扫码目标以便重试', async () => {
  const clear = jest.fn()
  await expect(sendFriendRequestAndClear('friend-id', async () => { throw new Error('offline') }, clear))
    .rejects.toThrow('offline')
  expect(clear).not.toHaveBeenCalled()
})

test('匿名申请人显示明确占位名称，且保留脱敏身份提示', () => {
  expect(friendRequestDisplayName('  ')).toBe('未设置昵称')
  expect(friendRequestDisplayName('阿北')).toBe('阿北')
})

test('移除一条好友申请不影响其他申请', () => {
  const before = [
    { requestId: 'r1', displayName: '甲', maskedIdentity: '尾号 0011', createdAt: 1 },
    { requestId: 'r2', displayName: '乙', maskedIdentity: '尾号 0022', createdAt: 2 },
  ]
  expect(removeFriendRequest(before, 'r1')).toEqual([before[1]])
  expect(removeFriendRequest(before, 'r1')).not.toBe(before)
})

test('只在服务端成功回应后从收件箱移除申请', async () => {
  const remove = jest.fn()
  await expect(respondToFriendRequestAndRemove('r1', 'accept', async () => ({ ok: true }), remove))
    .resolves.toEqual({ ok: true })
  expect(remove).toHaveBeenCalledTimes(1)
  expect(remove).toHaveBeenCalledWith('r1')
})

test('回应好友申请失败时保留列表项供重试', async () => {
  const remove = jest.fn()
  await expect(respondToFriendRequestAndRemove('r2', 'reject', async () => { throw new Error('offline') }, remove))
    .rejects.toThrow('offline')
  expect(remove).not.toHaveBeenCalled()
})

test('仅有待处理申请时显示徽标数', () => {
  expect(friendRequestBadge(2)).toBe('2')
  expect(friendRequestBadge(0)).toBe('')
  expect(friendRequestBadge(-1)).toBe('')
})
