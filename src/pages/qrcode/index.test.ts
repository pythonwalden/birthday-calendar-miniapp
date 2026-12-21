import React from 'react'
import Taro from '@tarojs/taro'
import QrcodePage from './index'
import { callApi } from '../../services/api'

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: jest.fn(),
}))
jest.mock('@tarojs/components', () => ({ View: 'View', Text: 'Text', Image: 'Image' }))
jest.mock('@tarojs/taro', () => ({
  __esModule: true,
  default: {
    showToast: jest.fn(), showModal: jest.fn(), openSetting: jest.fn(),
    authorize: jest.fn(),
    getTempFileURL: jest.fn(), downloadFile: jest.fn(), saveImageToPhotosAlbum: jest.fn(),
  },
}))
jest.mock('../../components/AppTopbar', () => () => null)
jest.mock('../../services/api', () => ({ callApi: jest.fn() }))

let hookValues: unknown[]
let hookIndex: number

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

function renderPage(values: unknown[] = ['', false, '']) {
  hookIndex = 0
  hookValues = values.slice()
  ;(React.useState as jest.Mock).mockImplementation((initial: unknown) => {
    const index = hookIndex++
    if (hookValues[index] === undefined) hookValues[index] = initial
    return [hookValues[index], (next: unknown) => {
      hookValues[index] = typeof next === 'function'
        ? (next as (value: unknown) => unknown)(hookValues[index])
        : next
    }]
  })
  return QrcodePage()
}

async function flushPageActions() {
  await new Promise(resolve => setTimeout(resolve, 0))
}

beforeEach(() => {
  jest.clearAllMocks()
  ;(callApi as jest.Mock).mockResolvedValue({ fileID: 'cloud://friend-code.png' })
  ;(Taro.saveImageToPhotosAlbum as jest.Mock).mockResolvedValue({})
  ;(Taro.authorize as jest.Mock).mockResolvedValue({})
})

test('生成好友码后通过微信原生云文件接口下载并显示本地图片', async () => {
  const originalWx = (globalThis as any).wx
  const downloadFile = jest.fn(({ success }: any) => success({ tempFilePath: '/tmp/friend-code.png' }))
  Object.defineProperty(globalThis, 'wx', {
    configurable: true,
    value: { cloud: { downloadFile } },
  })
  try {
    const tree = renderPage()
    findByClass(tree, 'primary-btn').props.onClick()
    await flushPageActions()

    expect(callApi).toHaveBeenCalledWith('getQrcode')
    expect(downloadFile).toHaveBeenCalledWith(expect.objectContaining({ fileID: 'cloud://friend-code.png' }))
    expect(hookValues[0]).toBe('/tmp/friend-code.png')
    expect(hookValues[2]).toBe('cloud://friend-code.png')
  } finally {
    if (originalWx === undefined) delete (globalThis as any).wx
    else Object.defineProperty(globalThis, 'wx', { configurable: true, value: originalWx })
  }
})

test('保存好友码先下载云文件，再调用系统相册保存接口', async () => {
  const originalWx = (globalThis as any).wx
  const downloadFile = jest.fn(({ success }: any) => success({ tempFilePath: '/tmp/friend-code.png' }))
  Object.defineProperty(globalThis, 'wx', {
    configurable: true,
    value: { cloud: { downloadFile } },
  })
  try {
    const tree = renderPage(['/tmp/old.png', false, 'cloud://friend-code.png'])
    findByClass(tree, 'qr-secondary').props.onClick()
    await flushPageActions()

    expect(downloadFile).toHaveBeenCalledWith(expect.objectContaining({ fileID: 'cloud://friend-code.png' }))
    expect(Taro.authorize).toHaveBeenCalledWith({ scope: 'scope.writePhotosAlbum' })
    expect(Taro.saveImageToPhotosAlbum).toHaveBeenCalledWith({ filePath: '/tmp/friend-code.png' })
  } finally {
    if (originalWx === undefined) delete (globalThis as any).wx
    else Object.defineProperty(globalThis, 'wx', { configurable: true, value: originalWx })
  }
})

test('保存失败时显示真实失败原因，方便用户知道如何处理', async () => {
  const originalWx = (globalThis as any).wx
  const downloadFile = jest.fn(({ success }: any) => success({ tempFilePath: '/tmp/friend-code.png' }))
  Object.defineProperty(globalThis, 'wx', {
    configurable: true,
    value: { cloud: { downloadFile } },
  })
  ;(Taro.saveImageToPhotosAlbum as jest.Mock).mockRejectedValue({ errMsg: 'saveImageToPhotosAlbum:fail file not found' })
  try {
    const tree = renderPage(['/tmp/friend-code.png', false, 'cloud://friend-code.png'])
    findByClass(tree, 'qr-secondary').props.onClick()
    await flushPageActions()

    expect(Taro.showModal).toHaveBeenCalledWith(expect.objectContaining({
      title: '保存未完成',
      content: expect.stringContaining('file not found'),
    }))
  } finally {
    if (originalWx === undefined) delete (globalThis as any).wx
    else Object.defineProperty(globalThis, 'wx', { configurable: true, value: originalWx })
  }
})

test('好友码生成接口失败后解除忙碌状态并允许重新生成', async () => {
  const originalWx = (globalThis as any).wx
  const downloadFile = jest.fn(({ success }: any) => success({ tempFilePath: '/tmp/retried-friend-code.png' }))
  Object.defineProperty(globalThis, 'wx', {
    configurable: true,
    value: { cloud: { downloadFile } },
  })
  ;(callApi as jest.Mock)
    .mockRejectedValueOnce(new Error('network timeout'))
    .mockResolvedValueOnce({ fileID: 'cloud://friend-code-retry.png' })
  try {
    const tree = renderPage()
    findByClass(tree, 'primary-btn').props.onClick()
    await flushPageActions()

    expect(Taro.showToast).toHaveBeenCalledWith({ title: 'network timeout', icon: 'none' })
    expect(hookValues[1]).toBe(false)

    const retryTree = renderPage(['', hookValues[1], ''])
    findByClass(retryTree, 'primary-btn').props.onClick()
    await flushPageActions()

    expect(callApi).toHaveBeenCalledTimes(2)
    expect(hookValues[0]).toBe('/tmp/retried-friend-code.png')
    expect(hookValues[2]).toBe('cloud://friend-code-retry.png')
  } finally {
    if (originalWx === undefined) delete (globalThis as any).wx
    else Object.defineProperty(globalThis, 'wx', { configurable: true, value: originalWx })
  }
})

test('相册权限被拒时提示前往设置，并只在用户确认后打开设置', async () => {
  const originalWx = (globalThis as any).wx
  const downloadFile = jest.fn(({ success }: any) => success({ tempFilePath: '/tmp/friend-code.png' }))
  Object.defineProperty(globalThis, 'wx', {
    configurable: true,
    value: { cloud: { downloadFile } },
  })
  ;(Taro.saveImageToPhotosAlbum as jest.Mock).mockRejectedValue({ errMsg: 'saveImageToPhotosAlbum:fail auth deny' })
  try {
    const tree = renderPage(['/tmp/friend-code.png', false, 'cloud://friend-code.png'])
    findByClass(tree, 'qr-secondary').props.onClick()
    await flushPageActions()

    expect(Taro.showModal).toHaveBeenCalledWith(expect.objectContaining({ title: '需要相册权限' }))
    const modal = (Taro.showModal as jest.Mock).mock.calls[0][0]
    modal.success({ confirm: true })
    expect(Taro.openSetting).toHaveBeenCalledWith({})
  } finally {
    if (originalWx === undefined) delete (globalThis as any).wx
    else Object.defineProperty(globalThis, 'wx', { configurable: true, value: originalWx })
  }
})
