import React from 'react'
import Taro from '@tarojs/taro'
import MinePage from './index'
import { callApi } from '../../services/api'

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: jest.fn(),
  useEffect: jest.fn(),
}))
jest.mock('@tarojs/components', () => ({ View: 'View', Text: 'Text', Image: 'Image' }))
jest.mock('@tarojs/taro', () => ({
  __esModule: true,
  default: { redirectTo: jest.fn() },
}))
jest.mock('../../components/AppTopbar', () => () => null)
jest.mock('../../services/api', () => ({ callApi: jest.fn() }))

let hookValues: unknown[]
let hookIndex: number
let effects: Array<() => unknown>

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
    if (hookValues[index] === undefined) hookValues[index] = initial
    return [hookValues[index], (next: unknown) => {
      hookValues[index] = typeof next === 'function'
        ? (next as (value: unknown) => unknown)(hookValues[index])
        : next
    }]
  })
  ;(React.useEffect as jest.Mock).mockImplementation(effect => { effects.push(effect) })
  return MinePage()
}

async function flushPageActions() {
  await new Promise(resolve => setTimeout(resolve, 0))
}

beforeEach(() => {
  jest.resetAllMocks()
  hookValues = [null, false, '']
  ;(Taro.redirectTo as jest.Mock).mockImplementation(() => {})
})

test('生日读取失败时显示重试而不是误报未填写，重试成功后展示空状态', async () => {
  ;(callApi as jest.Mock)
    .mockRejectedValueOnce(new Error('network timeout'))
    .mockResolvedValueOnce(null)

  renderPage()
  effects.forEach(effect => effect())
  await flushPageActions()

  let tree = renderPage()
  expect(findByClass(tree, 'mine-load-error')).not.toBeNull()
  expect(findByClass(tree, 'mine-empty')).toBeNull()

  findByClass(tree, 'mine-retry').props.onClick()
  await flushPageActions()
  tree = renderPage()

  expect(callApi).toHaveBeenCalledTimes(2)
  expect(findByClass(tree, 'mine-empty')).not.toBeNull()
  expect(findByClass(tree, 'mine-load-error')).toBeNull()
})

test('生日信息加载后展示本人生日并可进入修改表单', async () => {
  ;(callApi as jest.Mock).mockResolvedValue({
    type: 'solar',
    solarDate: '2000-01-02',
    displayName: '小林',
    lunar: null,
    thisYear: { date: '2026-01-02', skipped: false },
  })

  renderPage()
  effects.forEach(effect => effect())
  await flushPageActions()
  expect(callApi).toHaveBeenCalledWith('getMyBirthday')
  expect(hookValues[0]).toMatchObject({ displayName: '小林' })
  const tree = renderPage()

  expect(findByClass(tree, 'mine-name').props.children).toBe('小林')
  expect(findByClass(tree, 'mine-birthday')).not.toBeNull()
  findByClass(tree, 'mine-edit').props.onClick()
  expect(Taro.redirectTo).toHaveBeenCalledWith({ url: '/pages/birthday-form/index' })
})
