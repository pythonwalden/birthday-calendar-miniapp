import { withTimeout } from './async'

test('异步操作在时限内完成时返回结果', async () => {
  await expect(withTimeout(Promise.resolve('ok'), 50, '超时')).resolves.toBe('ok')
})

test('异步操作超时返回可展示错误', async () => {
  const pending = new Promise<never>(() => {})
  await expect(withTimeout(pending, 5, '二维码服务响应超时')).rejects.toThrow('二维码服务响应超时')
})
