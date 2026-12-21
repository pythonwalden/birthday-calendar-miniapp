const cloud = require('wx-server-sdk')
const { resolveHandler } = require('./router')
const { BizError } = require('./errors')

function safeErrorCode(error) {
  const code = error && (error.code || error.errCode)
  if (typeof code === 'number' && Number.isFinite(code)) return code
  if (typeof code === 'string' && /^[A-Z0-9_-]{1,48}$/i.test(code)) return code
  return 'UNKNOWN'
}

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  const db = cloud.database()
  try {
    const action = event && event.action
    const handler = resolveHandler(action)
    if (!handler) return { code: 40400, message: '未知操作: ' + action, data: null }
    const data = await handler({ db, cloud, openid: OPENID, params: (event && event.params) || {} })
    return { code: 0, message: 'ok', data }
  } catch (err) {
    if (err && err.bizCode) return { code: err.bizCode, message: err.message, data: null }
    const action = event && typeof event.action === 'string' ? event.action.slice(0, 40) : 'unknown'
    console.error('[api] unhandled', action, { code: safeErrorCode(err) })
    return { code: 50000, message: '服务开小差了，请稍后再试', data: null }
  }
}
