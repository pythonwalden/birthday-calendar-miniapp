import Taro from '@tarojs/taro'

interface ApiResult<T> { code: number; message: string; data: T }

// 只有读取操作允许自动重试。写操作即使响应丢失，也可能已经在服务端提交，
// 自动重试会造成重复生日、重复申请或状态被再次覆盖。
const RETRIABLE_READ_ACTIONS = new Set([
  'getCalendar',
  'getFriends',
  'getFriendInviteProfile',
  'getFriendRequests',
  'getMyBirthday',
])

export interface ApiError extends Error { code?: number }

async function invoke<T>(action: string, params: Record<string, unknown>): Promise<T> {
  const res = await Taro.cloud.callFunction({ name: 'api', data: { action, params } })
  const r = res.result as ApiResult<T>
  if (!r || typeof r.code !== 'number') throw new Error('服务无响应，请稍后再试')
  if (r.code !== 0) {
    const error = new Error(r.message || '操作失败') as ApiError
    error.code = r.code
    throw error
  }
  return r.data
}

/** 网络类失败（连接/超时）重试 1 次；业务错误（code!==0）不重试 */
export async function callApi<T>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  try {
    return await invoke<T>(action, params)
  } catch (e: any) {
    const msg = String(e && (e.message || e.errMsg || ''))
    const isNetwork = /fail|timeout|abort|network/i.test(msg) && !msg.includes('服务无响应')
    if (!isNetwork || !RETRIABLE_READ_ACTIONS.has(action)) throw e
    return await invoke<T>(action, params)
  }
}

export interface CalendarMark { displayName: string; avatar?: string; label: string }
export interface CalendarDayInfo { lunarDay: string; festival?: string; solarTerm?: string }
export interface CalendarResult {
  marks: Record<string, CalendarMark[]>
  skipped: { displayName: string; label: string }[]
  dayInfo?: Record<string, CalendarDayInfo>
  hasMyBirthday?: boolean
}
export interface BirthdayRecord {
  _id?: string
  displayName: string
  avatar?: string
  avatarFileId?: string
  type: 'solar' | 'lunar'
  solarDate: string | null
  lunar: { year: number; month: number; day: number; isLeap: boolean; leapPreference: 'ordinary' | 'leapOnly' } | null
  /** 云端附带的"今年对应日期"（农历按年换算，与月历同口径）；未填生日时无此字段 */
  thisYear?: { date: string | null; label: string; skipped: boolean }
  /** 云端还原的"出生当天阳历日期"（农历记录还原出生当年）；编辑页回填用 */
  birthSolarDate?: string | null
}

export interface FriendInviteProfile {
  displayName: string
  avatar?: string
  maskedIdentity: string
}
export interface CreateFriendRequestResult {
  status: 'pending' | 'already-friend' | 'already-pending' | 'incoming-request'
}
export interface FriendRequestInfo {
  requestId: string
  displayName: string
  avatar?: string
  maskedIdentity: string
  createdAt: number
}
export interface FriendRequestsResult { requests: FriendRequestInfo[] }
export interface RespondFriendRequestResult { status: 'accepted' | 'rejected' }
export interface UpdateFriendRemarkResult { ok: true; remark: string }
export interface FriendInfo {
  friendOpenid: string
  displayName: string
  avatar?: string
  remark: string
  thisYear: { date: string | null; label: string; skipped: boolean }
}
export interface FriendsResult { friends: FriendInfo[] }
