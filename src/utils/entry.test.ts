import { entryKey, getEntryErrorMessage, getEntryScene, resolveEntry, shouldHandleWarmEntry, shouldSkipEntry } from './entry'

const OID = 'oFriend_openid-xxxxxxxxxxxxxxxxx'

test('好友码从前台唤起时可识别为需要处理的入口', () => {
  const options = { query: { scene: encodeURIComponent(`F:${OID}`) } }
  const scene = getEntryScene(options)
  expect(scene).toEqual({ type: 'friend', openid: OID })
  expect(shouldHandleWarmEntry(options)).toBe(true)
  expect(entryKey(scene)).toBe(`friend:${OID}`)
})

test('没有扫码参数的前台唤起不重复触发入口流程', () => {
  expect(shouldHandleWarmEntry({ query: {} })).toBe(false)
  expect(entryKey(getEntryScene(undefined))).toBe('')
})

test('只拦截处理中入口，不拦截成功后再次扫描同一个二维码', () => {
  const key = `friend:${OID}`
  expect(shouldSkipEntry(key, key)).toBe(true)
  expect(shouldSkipEntry(key, '')).toBe(false)
})

test('入口异常优先展示服务错误消息，未知异常使用通用提示', () => {
  expect(getEntryErrorMessage({ message: '网络超时' })).toBe('网络超时')
  expect(getEntryErrorMessage({})).toBe('进入失败，请退出重试')
  expect(getEntryErrorMessage(null)).toBe('进入失败，请退出重试')
})

test('首次进入统一落到月历，好友码只暂存邀请不自动接受', () => {
  expect(resolveEntry(getEntryScene(undefined))).toEqual({
    destination: '/pages/calendar/index', pendingFriendOpenid: '', redirectAfterInit: false,
  })
  expect(resolveEntry({ type: 'book', openid: '' })).toEqual({
    destination: '/pages/calendar/index', pendingFriendOpenid: '', redirectAfterInit: false,
  })
  expect(resolveEntry({ type: 'friend', openid: OID })).toEqual({
    destination: '/pages/calendar/index', pendingFriendOpenid: OID, redirectAfterInit: true,
  })
})
