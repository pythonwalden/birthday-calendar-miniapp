const mockCloud = {
  DYNAMIC_CURRENT_ENV: 'dynamic',
  init: jest.fn(),
  getWXContext: jest.fn(() => ({ OPENID: 'oSensitiveOpenid-xxxxxxxxxxxxxx' })),
  database: jest.fn(() => ({}))
}

jest.mock('wx-server-sdk', () => mockCloud)
jest.mock('../router', () => ({ resolveHandler: jest.fn() }))

const { resolveHandler } = require('../router')
const { main } = require('../index')

beforeEach(() => jest.clearAllMocks())

test('未处理的云函数异常只记录错误码，不输出原始错误或 OpenID', async () => {
  const secret = 'oSensitiveOpenid-xxxxxxxxxxxxxx'
  const failure = new Error(`database error for ${secret}`)
  failure.code = 'DB_DOWN'
  resolveHandler.mockReturnValue(async () => { throw failure })
  const log = jest.spyOn(console, 'error').mockImplementation(() => {})

  try {
    await expect(main({ action: 'getFriends' })).resolves.toEqual({
      code: 50000,
      message: '服务开小差了，请稍后再试',
      data: null
    })
    expect(JSON.stringify(log.mock.calls)).not.toContain(secret)
    expect(JSON.stringify(log.mock.calls)).not.toContain('database error')
    expect(log).toHaveBeenCalledWith('[api] unhandled', 'getFriends', { code: 'DB_DOWN' })
  } finally {
    log.mockRestore()
  }
})
