import Taro from '@tarojs/taro'
import { callApi } from './api'

jest.mock('@tarojs/taro', () => ({
  __esModule: true,
  default: { cloud: { callFunction: jest.fn() } },
}))

const callFunction = Taro.cloud.callFunction as jest.Mock

beforeEach(() => callFunction.mockReset())

test('云函数调用发送 api action 与参数，并解包成功结果', async () => {
  callFunction.mockResolvedValue({ result: { code: 0, message: '', data: { ok: true } } })

  await expect(callApi('getFriends', { year: 2026 })).resolves.toEqual({ ok: true })
  expect(callFunction).toHaveBeenCalledWith({
    name: 'api',
    data: { action: 'getFriends', params: { year: 2026 } },
  })
})

test('业务错误原样保留错误码且不重试', async () => {
  callFunction.mockResolvedValue({ result: { code: 40300, message: '无权处理' } })

  await expect(callApi('respondFriendRequest')).rejects.toMatchObject({ code: 40300, message: '无权处理' })
  expect(callFunction).toHaveBeenCalledTimes(1)
})

test('写操作网络错误不自动重试，避免首次已成功但响应丢失时重复写入', async () => {
  callFunction
    .mockRejectedValueOnce(new Error('cloud call fail: network timeout'))
    .mockResolvedValueOnce({ result: { code: 0, message: '', data: { status: 'accepted' } } })

  await expect(callApi('respondFriendRequest')).rejects.toThrow('cloud call fail: network timeout')
  expect(callFunction).toHaveBeenCalledTimes(1)
})

test('读取操作网络错误只重试一次并返回第二次成功结果', async () => {
  callFunction
    .mockRejectedValueOnce(new Error('cloud call fail: network timeout'))
    .mockResolvedValueOnce({ result: { code: 0, message: '', data: { marks: {} } } })

  await expect(callApi('getCalendar')).resolves.toEqual({ marks: {} })
  expect(callFunction).toHaveBeenCalledTimes(2)
})

test('两次网络调用都失败时将第二次错误交给界面', async () => {
  const finalError = new Error('network timeout')
  callFunction.mockRejectedValueOnce(new Error('network fail')).mockRejectedValueOnce(finalError)

  await expect(callApi('getCalendar')).rejects.toBe(finalError)
  expect(callFunction).toHaveBeenCalledTimes(2)
})
