import { parseScene } from './scene'

const OID = 'oOwner_openid-xxxxxxxxxxxxxxxxx'

// 旧进册码不再作为新邀请入口，避免游客启动时被隐式加入旧生日册。
test('纯 openid → 无邀请', () => expect(parseScene(OID)).toEqual({ type: 'book', openid: '' }))
test('URL 编码后的纯 openid → 无邀请', () => expect(parseScene(encodeURIComponent(OID))).toEqual({ type: 'book', openid: '' }))
// 好友码
test('F: 前缀 → friend 类型', () => expect(parseScene('F:' + OID)).toEqual({ type: 'friend', openid: OID }))
test('编码后的 F: 码 → friend 类型', () =>
  expect(parseScene(encodeURIComponent('F:' + OID))).toEqual({ type: 'friend', openid: OID }))
test('F: 后非法 openid → 无邀请', () => expect(parseScene('F:bad')).toEqual({ type: 'book', openid: '' }))
// 非法一律按无邀请处理（与旧版等价）
test('空/undefined → 无邀请', () => {
  expect(parseScene('')).toEqual({ type: 'book', openid: '' })
  expect(parseScene(undefined)).toEqual({ type: 'book', openid: '' })
})
test('恶意串 → 无邀请', () => expect(parseScene('javascript:alert(1)')).toEqual({ type: 'book', openid: '' }))
test('解码失败 → 无邀请', () => expect(parseScene('%E4%BA%')).toEqual({ type: 'book', openid: '' }))
