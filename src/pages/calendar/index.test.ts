import React from 'react'
import Taro, { useDidShow, useShareAppMessage, useShareTimeline } from '@tarojs/taro'
import CalendarPage from './index'
import { callApi } from '../../services/api'

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: jest.fn(),
  useEffect: jest.fn(),
  useCallback: jest.fn((callback: unknown) => callback),
  useRef: jest.fn(),
}))
jest.mock('@tarojs/components', () => ({ View: 'View', Text: 'Text', Image: 'Image' }))
jest.mock('@tarojs/taro', () => ({
  __esModule: true,
  default: {
    getStorageSync: jest.fn(), removeStorageSync: jest.fn(),
    navigateTo: jest.fn(), showToast: jest.fn(),
  },
  useDidShow: jest.fn(),
  useShareAppMessage: jest.fn(),
  useShareTimeline: jest.fn(),
}))
jest.mock('../../components/AppTopbar', () => () => null)
jest.mock('../../services/api', () => ({ callApi: jest.fn() }))

const INVITER = 'oFriend_openid-xxxxxxxxxxxx'
let hookValues: unknown[]
let hookIndex: number
let effects: Array<() => unknown>
let didShowHandlers: Array<() => unknown>
let warning: jest.SpyInstance
let requestRef: { current: number }
let shareMessageCallback: (() => unknown) | undefined
let shareTimelineCallback: (() => unknown) | undefined

function findByClass(node: any, className: string): any {
  if (!node || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findByClass(child, className)
      if (found) return found
    }
    return null
  }
  if (typeof node.props?.className === 'string' && node.props.className.split(/\s+/).includes(className)) return node
  for (const child of Array.isArray(node.props?.children) ? node.props.children : [node.props?.children]) {
    const found = findByClass(child, className)
    if (found) return found
  }
  return null
}

function renderPage() {
  hookIndex = 0
  effects = []
  ;(React.useState as jest.Mock).mockImplementation((initial: unknown) => {
    const index = hookIndex++
    if (hookValues[index] === undefined) {
      hookValues[index] = typeof initial === 'function' ? (initial as () => unknown)() : initial
    }
    return [hookValues[index], (next: unknown) => {
      hookValues[index] = typeof next === 'function'
        ? (next as (value: unknown) => unknown)(hookValues[index])
        : next
    }]
  })
  return CalendarPage()
}

function runEffects() {
  const pending = effects.slice()
  effects = []
  pending.forEach(effect => effect())
}

async function flushPageActions() {
  await new Promise(resolve => setTimeout(resolve, 0))
}

beforeEach(() => {
  jest.clearAllMocks()
  warning = jest.spyOn(console, 'warn').mockImplementation(() => {})
  hookValues = []
  requestRef = { current: 0 }
  ;(React.useRef as jest.Mock).mockReturnValue(requestRef)
  ;(Taro.getStorageSync as jest.Mock).mockReturnValue(INVITER)
  ;(Taro.removeStorageSync as jest.Mock).mockImplementation(() => {})
  ;(Taro.navigateTo as jest.Mock).mockImplementation(() => {})
  ;(Taro.showToast as jest.Mock).mockImplementation(() => {})
  ;(callApi as jest.Mock).mockImplementation(async action => {
    if (action === 'getFriendInviteProfile') return { displayName: '小林', maskedIdentity: '身份尾号 2abc' }
    if (action === 'getCalendar') return { marks: {}, skipped: [] }
    if (action === 'getFriendRequests') return { requests: [] }
    return { status: 'pending' }
  })
  ;(React.useEffect as jest.Mock).mockImplementation(effect => { effects.push(effect) })
  ;(useDidShow as jest.Mock).mockImplementation(handler => { didShowHandlers.push(handler) })
  ;(useShareAppMessage as jest.Mock).mockImplementation(callback => { shareMessageCallback = callback })
  ;(useShareTimeline as jest.Mock).mockImplementation(callback => { shareTimelineCallback = callback })
  didShowHandlers = []
})

afterEach(() => warning.mockRestore())

test('日历页注册转发和朋友圈分享内容', () => {
  renderPage()

  expect(shareMessageCallback?.()).toEqual({
    title: '生日日历｜记住每一个重要日子',
    path: '/pages/calendar/index',
  })
  expect(shareTimelineCallback?.()).toEqual({
    title: '生日日历｜记住每一个重要日子',
    query: '',
  })
})

test('日历格子显示农历日和节日名称', async () => {
  ;(Taro.getStorageSync as jest.Mock).mockReturnValue('')
  // 固定月份，避免测试跑在其他月份时找不到 2026-09 的节日 fixture。
  hookValues[0] = 2026
  hookValues[1] = 9
  ;(callApi as jest.Mock).mockImplementation(async action => {
    if (action === 'getCalendar') return {
      marks: {}, skipped: [],
      dayInfo: {
        '2026-09-24': { lunarDay: '十四' },
        '2026-09-25': { lunarDay: '十五', festival: '中秋节' },
      },
    }
    if (action === 'getFriendRequests') return { requests: [] }
    return { status: 'pending' }
  })

  renderPage()
  runEffects()
  await flushPageActions()

  const tree = renderPage()
  expect(findByClass(tree, 'cal-festival-label')?.props.children).toBe('中秋节')
  expect(findByClass(tree, 'cal-lunar-label')).not.toBeNull()
})

test('本人未填写生日时显示非阻断提示，点击后进入生日表单', async () => {
  ;(Taro.getStorageSync as jest.Mock).mockReturnValue('')
  ;(callApi as jest.Mock).mockImplementation(async action => {
    if (action === 'getCalendar') return { marks: {}, skipped: [], hasMyBirthday: false }
    if (action === 'getFriendRequests') return { requests: [] }
    return { status: 'pending' }
  })

  renderPage()
  runEffects()
  await flushPageActions()

  const tree = renderPage()
  expect(findByClass(tree, 'cal-profile-hint')).not.toBeNull()
  findByClass(tree, 'cal-profile-hint-action').props.onClick()
  expect(Taro.navigateTo).toHaveBeenCalledWith({ url: '/pages/birthday-form/index' })
  expect(findByClass(tree, 'cal-card')).not.toBeNull()
})

test('本人已有生日时不显示完善资料提示', async () => {
  ;(Taro.getStorageSync as jest.Mock).mockReturnValue('')
  ;(callApi as jest.Mock).mockImplementation(async action => {
    if (action === 'getCalendar') return { marks: {}, skipped: [], hasMyBirthday: true }
    if (action === 'getFriendRequests') return { requests: [] }
    return { status: 'pending' }
  })

  renderPage()
  runEffects()
  await flushPageActions()

  expect(findByClass(renderPage(), 'cal-profile-hint')).toBeNull()
})

test('扫描邀请先展示发起人并等待用户点击，不会自动创建好友申请', async () => {
  const initialTree = renderPage()
  expect(findByClass(initialTree, 'cal-invite')).not.toBeNull()
  runEffects()
  await flushPageActions()

  expect(callApi).toHaveBeenCalledWith('getFriendInviteProfile', { friendOpenid: INVITER })
  expect(callApi).toHaveBeenCalledWith('getCalendar', expect.objectContaining({ year: expect.any(Number), month: expect.any(Number) }))
  expect(callApi).not.toHaveBeenCalledWith('createFriendRequest', expect.anything())

  const readyTree = renderPage()
  findByClass(readyTree, 'primary-btn').props.onClick()
  await flushPageActions()
  expect(callApi).toHaveBeenCalledWith('createFriendRequest', { friendOpenid: INVITER })
  expect(Taro.removeStorageSync).toHaveBeenCalledWith('pendingFriendOpenid')
  expect(Taro.showToast).toHaveBeenCalledWith({ title: '好友申请已发送', icon: 'success' })
})

test('好友申请发送失败时保留邀请，可重试', async () => {
  ;(callApi as jest.Mock).mockImplementation(async action => {
    if (action === 'getFriendInviteProfile') return { displayName: '小林', maskedIdentity: '身份尾号 2abc' }
    if (action === 'getCalendar') return { marks: {}, skipped: [] }
    if (action === 'createFriendRequest') throw new Error('网络超时')
    return { requests: [] }
  })
  renderPage()
  runEffects()
  await flushPageActions()

  const readyTree = renderPage()
  findByClass(readyTree, 'primary-btn').props.onClick()
  await flushPageActions()
  expect(hookValues[9]).toBe(INVITER)
  expect(Taro.removeStorageSync).not.toHaveBeenCalled()
  expect(findByClass(renderPage(), 'cal-invite-error')).not.toBeNull()
})

test('日历读取失败时显示重试，恢复后展示空月历状态', async () => {
  let calendarCalls = 0
  ;(callApi as jest.Mock).mockImplementation(async action => {
    if (action === 'getFriendInviteProfile') return { displayName: '小林', maskedIdentity: '身份尾号 2abc' }
    if (action === 'getCalendar') {
      calendarCalls += 1
      if (calendarCalls === 1) throw new Error('network timeout')
      return { marks: {}, skipped: [] }
    }
    if (action === 'getFriendRequests') return { requests: [] }
    return { status: 'pending' }
  })

  renderPage()
  runEffects()
  await flushPageActions()

  let tree = renderPage()
  expect(findByClass(tree, 'cal-load-error')).not.toBeNull()
  findByClass(tree, 'cal-retry').props.onClick()
  await flushPageActions()
  tree = renderPage()

  expect(calendarCalls).toBe(2)
  expect(findByClass(tree, 'cal-load-error')).toBeNull()
  expect(findByClass(tree, 'cal-empty-box')).not.toBeNull()
})

test('日历按钮和横向手势可以跨年翻月，并重新加载对应月份', async () => {
  renderPage()
  hookValues[0] = 2026
  hookValues[1] = 12
  hookValues[4] = '2026-12-25'

  const decemberTree = renderPage()
  findByClass(decemberTree, 'cal-round-btn').props.onClick()
  expect(hookValues.slice(0, 2)).toEqual([2027, 1])
  expect(hookValues[4]).toBe('')

  renderPage()
  runEffects()
  await flushPageActions()
  expect(callApi).toHaveBeenCalledWith('getCalendar', { year: 2027, month: 1 })

  const januaryTree = renderPage()
  findByClass(januaryTree, 'cal-card').props.onTouchStart({ touches: [{ clientX: 100, clientY: 50 }] })
  const gestureTree = renderPage()
  findByClass(gestureTree, 'cal-card').props.onTouchEnd({ changedTouches: [{ clientX: 180, clientY: 52 }] })
  expect(hookValues.slice(0, 2)).toEqual([2026, 12])
})

test('从好友页返回时刷新当前月份，删除好友后不保留旧寿星', async () => {
  let calendarCalls = 0
  ;(Taro.getStorageSync as jest.Mock).mockReturnValue('')
  ;(callApi as jest.Mock).mockImplementation(async action => {
    if (action === 'getCalendar') {
      calendarCalls += 1
      return calendarCalls === 1
        ? { marks: { '2026-03-20': [{ displayName: '好友', avatar: '', label: '阳历3月20日' }] }, skipped: [] }
        : { marks: {}, skipped: [] }
    }
    if (action === 'getFriendRequests') return { requests: [] }
    return { status: 'pending' }
  })

  renderPage()
  runEffects()
  await flushPageActions()
  expect(calendarCalls).toBe(1)

  renderPage()
  const refreshOnShow = didShowHandlers[didShowHandlers.length - 1]
  refreshOnShow()
  await flushPageActions()

  expect(calendarCalls).toBe(2)
  expect(findByClass(renderPage(), 'cal-empty-box')).not.toBeNull()
})

test('月份快速切换时，旧请求返回结果不会覆盖较新的月份', async () => {
  ;(Taro.getStorageSync as jest.Mock).mockReturnValue('')
  const resolvers: Array<(value: unknown) => void> = []
  ;(callApi as jest.Mock).mockImplementation(async action => {
    if (action === 'getCalendar') return await new Promise(resolve => { resolvers.push(resolve) })
    if (action === 'getFriendRequests') return { requests: [] }
    return { status: 'pending' }
  })

  renderPage()
  runEffects()
  expect(resolvers).toHaveLength(1)

  const firstTree = renderPage()
  findByClass(firstTree, 'cal-round-btn').props.onClick()
  renderPage()
  runEffects()
  expect(resolvers).toHaveLength(2)

  resolvers[1]({ marks: { '2026-02-01': [{ displayName: '新月份', label: '阳历2月1日' }] }, skipped: [] })
  await flushPageActions()
  resolvers[0]({ marks: { '2026-01-01': [{ displayName: '旧月份', label: '阳历1月1日' }] }, skipped: [] })
  await flushPageActions()

  const tree = renderPage()
  expect(findByClass(tree, 'cal-name').props.children).toBe('新月份')
})
