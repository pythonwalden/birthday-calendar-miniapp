import React from 'react'
// @ts-expect-error React DOM runtime is installed; this repo omits @types/react-dom.
import { renderToStaticMarkup } from 'react-dom/server'
import Taro, { useDidShow, useLaunch } from '@tarojs/taro'
import App from './app'
import { callApi } from './services/api'

jest.mock('./app.css', () => ({}))
jest.mock('./config', () => ({ CLOUD_ENV: 'test-cloud-env' }))
jest.mock('./services/api', () => ({ callApi: jest.fn() }))
jest.mock('@tarojs/taro', () => ({
  __esModule: true,
  default: {
    cloud: { init: jest.fn() },
    getLaunchOptionsSync: jest.fn(),
    setStorageSync: jest.fn(),
    removeStorageSync: jest.fn(),
    reLaunch: jest.fn(),
    showToast: jest.fn(),
  },
  useLaunch: jest.fn(),
  useDidShow: jest.fn(),
}))

const OID = 'oFriend_openid-xxxxxxxxxxxx'
let launchHandler: () => void
let warmShowHandler: (options: unknown) => void

beforeEach(() => {
  jest.clearAllMocks()
  launchHandler = () => {}
  warmShowHandler = () => {}
  ;(useLaunch as jest.Mock).mockImplementation(handler => { launchHandler = handler })
  ;(useDidShow as jest.Mock).mockImplementation(handler => { warmShowHandler = handler })
  ;(Taro.getLaunchOptionsSync as jest.Mock).mockReturnValue({ scene: 1001, query: {} })
  ;(Taro.cloud.init as jest.Mock).mockImplementation(() => {})
  ;(Taro.reLaunch as jest.Mock).mockResolvedValue(undefined)
  ;(callApi as jest.Mock).mockResolvedValue(undefined)
  renderToStaticMarkup(React.createElement(App, null, React.createElement('span', null, 'calendar')))
})

test('普通首次启动初始化云环境后停留在月历，不发起资料或手机号授权', async () => {
  launchHandler()
  await new Promise<void>(resolve => setTimeout(resolve, 0))

  expect(Taro.cloud.init).toHaveBeenCalledWith({ env: 'test-cloud-env', traceUser: true })
  expect(callApi).toHaveBeenCalledTimes(1)
  expect(callApi).toHaveBeenCalledWith('init', { invitedBy: '' })
  expect(Taro.reLaunch).not.toHaveBeenCalled()
  expect(Taro.showToast).not.toHaveBeenCalled()
})

test('普通入口会清掉上一次残留的待处理好友邀请', async () => {
  launchHandler()
  await new Promise<void>(resolve => setTimeout(resolve, 0))

  expect(Taro.removeStorageSync).toHaveBeenCalledWith('pendingFriendOpenid')
})

test('扫描好友码只暂存邀请并进入月历，不自动发送好友申请', async () => {
  ;(Taro.getLaunchOptionsSync as jest.Mock).mockReturnValue({ query: { scene: `F:${OID}` } })
  launchHandler()
  await new Promise<void>(resolve => setTimeout(resolve, 0))

  expect(Taro.setStorageSync).toHaveBeenCalledWith('pendingFriendOpenid', OID)
  expect(callApi).toHaveBeenCalledTimes(1)
  expect(callApi).toHaveBeenCalledWith('init', { invitedBy: '' })
  expect(Taro.reLaunch).toHaveBeenCalledWith({ url: '/pages/calendar/index' })
})

test('小程序未退出时再次扫描同一个好友码仍会重新暂存邀请', async () => {
  ;(Taro.getLaunchOptionsSync as jest.Mock).mockReturnValue({ query: { scene: `F:${OID}` } })
  launchHandler()
  await new Promise<void>(resolve => setTimeout(resolve, 0))

  warmShowHandler({ query: { scene: `F:${OID}` } })
  await new Promise<void>(resolve => setTimeout(resolve, 0))

  expect(Taro.setStorageSync).toHaveBeenCalledTimes(2)
  expect(callApi).toHaveBeenCalledTimes(2)
  expect(Taro.reLaunch).toHaveBeenCalledTimes(2)
})
