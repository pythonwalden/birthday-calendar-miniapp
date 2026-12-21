import { friendDisplayName, friendInitial, replaceFriendRemark, removeFriend } from './friend-display'

test('备注优先于原名，并去除首尾空白', () => {
  expect(friendDisplayName('  北哥  ', '张三')).toBe('北哥')
})

test('无备注时回退原名，无名称时显示占位', () => {
  expect(friendDisplayName('', '张三')).toBe('张三')
  expect(friendDisplayName(undefined, '')).toBe('未命名好友')
})

test('头像首字使用最终展示名称', () => {
  expect(friendInitial('')).toBe('未')
  expect(friendInitial('阿梨')).toBe('阿')
})

test('备注更新返回新数组且不修改其他好友', () => {
  const before = [{ friendOpenid: 'f1', remark: '旧' }, { friendOpenid: 'f2', remark: '朋友2' }]
  const after = replaceFriendRemark(before, 'f1', '新')
  expect(after).not.toBe(before)
  expect(after[0].remark).toBe('新')
  expect(after[1]).toBe(before[1])
})

test('删除好友只从当前列表移除目标好友', () => {
  const before = [{ friendOpenid: 'f1' }, { friendOpenid: 'f2' }]
  const after = removeFriend(before, 'f1')
  expect(after).toEqual([{ friendOpenid: 'f2' }])
  expect(after).not.toBe(before)
})
