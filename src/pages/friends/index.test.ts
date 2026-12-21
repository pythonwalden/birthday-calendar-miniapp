import React from 'react'
import Taro, { usePullDownRefresh } from '@tarojs/taro'
import FriendsPage from './index'
import { callApi } from '../../services/api'
import { FriendInfo, FriendRequestInfo } from '../../services/api'

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: jest.fn(),
  useCallback: jest.fn((callback: unknown) => callback),
}))
jest.mock('@tarojs/components', () => ({
  View: 'View', Text: 'Text', Input: 'Input', Image: 'Image',
}))
jest.mock('@tarojs/taro', () => ({
  __esModule: true,
  default: { showToast: jest.fn(), showModal: jest.fn(), navigateTo: jest.fn(), stopPullDownRefresh: jest.fn() },
  useDidShow: jest.fn(),
  usePullDownRefresh: jest.fn(),
}))
jest.mock('../../components/AppTopbar', () => () => null)
jest.mock('../../services/api', () => ({ callApi: jest.fn() }))

let hookValues: unknown[]
let hookIndex: number

const request: FriendRequestInfo = {
  requestId: 'request-1',
  displayName: '小林',
  maskedIdentity: '身份尾号 2abc',
  createdAt: 1,
}
const friend: FriendInfo = {
  friendOpenid: 'friend-a',
  displayName: '小林',
  remark: '',
  thisYear: { date: null, label: '', skipped: false },
}
const otherFriend: FriendInfo = {
  friendOpenid: 'friend-b',
  displayName: '阿青',
  remark: '',
  thisYear: { date: null, label: '', skipped: false },
}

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

function findByText(node: any, text: string): any {
  if (!node || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findByText(child, text)
      if (found) return found
    }
    return null
  }
  if (node.props?.children === text) return node
  for (const child of Array.isArray(node.props?.children) ? node.props.children : [node.props?.children]) {
    const found = findByText(child, text)
    if (found) return found
  }
  return null
}

function renderPage(state: { requests?: FriendRequestInfo[]; friends?: FriendInfo[]; editingFriend?: FriendInfo | null; remarkDraft?: string } = {}) {
  hookIndex = 0
  hookValues = [
    state.friends || [], false, state.editingFriend || null, state.remarkDraft ?? '', false, '',
    state.requests || [], false, '', [],
  ]
  ;(React.useState as jest.Mock).mockImplementation((initial: unknown) => {
    const index = hookIndex++
    if (hookValues[index] === undefined) hookValues[index] = initial
    return [hookValues[index], (next: unknown) => {
      hookValues[index] = typeof next === 'function'
        ? (next as (value: unknown) => unknown)(hookValues[index])
        : next
    }]
  })
  return FriendsPage()
}

async function flushPageActions() {
  await new Promise(resolve => setTimeout(resolve, 0))
}

beforeEach(() => {
  jest.clearAllMocks()
  ;(Taro.showToast as jest.Mock).mockImplementation(() => {})
  ;(Taro.showModal as jest.Mock).mockImplementation(() => {})
  ;(callApi as jest.Mock).mockImplementation(async action => {
    if (action === 'getFriends') return { friends: [] }
    if (action === 'getFriendRequests') return { requests: [] }
    return { status: 'accepted' }
  })
})

test('接受申请调用审核接口，并在成功后刷新好友和待审核列表', async () => {
  const tree = renderPage({ requests: [request] })
  findByClass(tree, 'fr-request-accept').props.onClick()
  await flushPageActions()

  expect(callApi).toHaveBeenCalledWith('respondFriendRequest', { requestId: 'request-1', decision: 'accept' })
  expect(callApi).toHaveBeenCalledWith('getFriends', {})
  expect(callApi).toHaveBeenCalledWith('getFriendRequests', {})
  expect(hookValues[6]).toEqual([])
  expect(Taro.showToast).toHaveBeenCalledWith({ title: '已接受好友申请', icon: 'success' })
})

test('好友页下拉时重新读取好友资料和申请，并结束刷新动画', async () => {
  let refreshHandler: (() => void) | undefined
  ;(usePullDownRefresh as jest.Mock).mockImplementation((handler: () => void) => { refreshHandler = handler })

  renderPage()
  refreshHandler?.()
  await flushPageActions()

  expect(callApi).toHaveBeenCalledWith('getFriends', {})
  expect(callApi).toHaveBeenCalledWith('getFriendRequests', {})
  expect(Taro.stopPullDownRefresh).toHaveBeenCalled()
})

test('审核请求失败时申请仍保留，用户可重试', async () => {
  const failure = new Error('网络暂时不可用')
  ;(callApi as jest.Mock).mockImplementation(async action => {
    if (action === 'respondFriendRequest') throw failure
    return { friends: [], requests: [] }
  })
  const tree = renderPage({ requests: [request] })
  findByClass(tree, 'fr-request-reject').props.onClick()
  await flushPageActions()

  expect(hookValues[6]).toEqual([request])
  expect(Taro.showToast).toHaveBeenCalledWith({ title: failure.message, icon: 'none' })
})

test('待处理申请明确显示申请人姓名和脱敏身份', () => {
  const tree = renderPage({ requests: [request] })

  const name = findByClass(tree, 'fr-request-name').props.children
  expect(Array.isArray(name) ? name.join('') : name).toBe('小林 想添加你')
  expect(findByClass(tree, 'fr-request-id').props.children).toBe('身份尾号 2abc')
})

test('拒绝申请后调用拒绝接口并从收件箱刷新移除', async () => {
  const tree = renderPage({ requests: [request] })
  findByClass(tree, 'fr-request-reject').props.onClick()
  await flushPageActions()

  expect(callApi).toHaveBeenCalledWith('respondFriendRequest', { requestId: 'request-1', decision: 'reject' })
  expect(callApi).toHaveBeenCalledWith('getFriendRequests', {})
  expect(hookValues[6]).toEqual([])
  expect(Taro.showToast).toHaveBeenCalledWith({ title: '已拒绝好友申请', icon: 'success' })
})

test('编辑好友备注后保存到该好友条目并退出编辑态', async () => {
  ;(callApi as jest.Mock).mockImplementation(async action => {
    if (action === 'updateFriendRemark') return { remark: '大学同学' }
    if (action === 'getFriends') return { friends: [] }
    if (action === 'getFriendRequests') return { requests: [] }
    return { status: 'accepted' }
  })
  const initialTree = renderPage({ friends: [friend], editingFriend: friend })
  findByClass(initialTree, 'fr-editor-input').props.onInput({ detail: { value: '大学同学' } })
  const tree = renderPage({ friends: [friend], editingFriend: friend, remarkDraft: hookValues[3] as string })
  findByText(tree, '保存').props.onClick()
  await flushPageActions()

  expect(callApi).toHaveBeenCalledWith('updateFriendRemark', { friendOpenid: 'friend-a', remark: '大学同学' })
  expect(hookValues[0]).toEqual([{ ...friend, remark: '大学同学' }])
  expect(hookValues[2]).toBeNull()
  expect(Taro.showToast).toHaveBeenCalledWith({ title: '备注已保存', icon: 'success' })
})

test('删除好友要求确认，且只从当前用户列表移除指定好友', async () => {
  const tree = renderPage({ friends: [friend, otherFriend], editingFriend: friend })
  findByClass(tree, 'fr-editor-delete').props.onClick()
  const options = (Taro.showModal as jest.Mock).mock.calls[0][0]
  expect(options.title).toBe('删除好友')
  expect(options.content).toContain('对方仍可以看到你的生日')

  options.success({ confirm: true })
  await flushPageActions()

  expect(callApi).toHaveBeenCalledWith('deleteFriend', { friendOpenid: 'friend-a' })
  expect(hookValues[0]).toEqual([otherFriend])
  expect(Taro.showToast).toHaveBeenCalledWith({ title: '已删除好友', icon: 'success' })
})

test('取消删除好友不调用云函数', () => {
  const tree = renderPage({ friends: [friend], editingFriend: friend })
  findByClass(tree, 'fr-editor-delete').props.onClick()
  const options = (Taro.showModal as jest.Mock).mock.calls[0][0]
  options.success({ confirm: false, cancel: true })
  expect(callApi).not.toHaveBeenCalledWith('deleteFriend', expect.anything())
})
