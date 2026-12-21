import { useState, useEffect, useCallback, useRef } from 'react'
import { View, Text, Image } from '@tarojs/components'
import Taro, { useDidShow, useShareAppMessage, useShareTimeline } from '@tarojs/taro'
import AppTopbar from '../../components/AppTopbar'
import { callApi, CalendarResult, CalendarDayInfo, CreateFriendRequestResult, FriendInviteProfile } from '../../services/api'
import { buildMonthGrid, getSelectedDayMarks } from '../../utils/calendar'
import { friendDisplayName, friendInitial } from '../../utils/friend-display'
import { friendRequestBadge, sendFriendRequestAndClear } from '../../utils/friend-request'

const WEEK = ['一', '二', '三', '四', '五', '六', '日']
type TouchPoint = { clientX: number; clientY: number }
type TouchEventWithPoints = { touches?: TouchPoint[]; changedTouches?: TouchPoint[] }

export default function CalendarPage() {
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [marks, setMarks] = useState<CalendarResult['marks']>({})
  const [skipped, setSkipped] = useState<CalendarResult['skipped']>([])
  const [selected, setSelected] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [hasLoaded, setHasLoaded] = useState(false)
  const [touchStart, setTouchStart] = useState<{ x: number; y: number } | null>(null)
  const [pendingFriendOpenid, setPendingFriendOpenid] = useState(() => String(Taro.getStorageSync('pendingFriendOpenid') || ''))
  const [inviteProfile, setInviteProfile] = useState<FriendInviteProfile | null>(null)
  const [inviteLoading, setInviteLoading] = useState(false)
  const [inviteError, setInviteError] = useState('')
  const [inviteSendError, setInviteSendError] = useState('')
  const [sendingFriendRequest, setSendingFriendRequest] = useState(false)
  const [inviteRetry, setInviteRetry] = useState(0)
  const [friendRequestCount, setFriendRequestCount] = useState(0)
  const [dayInfo, setDayInfo] = useState<Record<string, CalendarDayInfo>>({})
  const [hasMyBirthday, setHasMyBirthday] = useState<boolean | null>(null)
  const loadRequestRef = useRef(0)

  useShareAppMessage(() => ({
    title: '生日日历｜记住每一个重要日子',
    path: '/pages/calendar/index',
  }))
  useShareTimeline(() => ({
    title: '生日日历｜记住每一个重要日子',
    query: '',
  }))

  const load = useCallback(async (y: number, m: number) => {
    const requestId = ++loadRequestRef.current
    setLoading(true)
    setLoadError('')
    setHasLoaded(false)
    setMarks({})
    setSkipped([])
    setDayInfo({})
    setHasMyBirthday(null)
    try {
      const result = await callApi<CalendarResult>('getCalendar', { year: y, month: m })
      if (requestId !== loadRequestRef.current) return
      setMarks(result.marks || {})
      setSkipped(result.skipped || [])
      setDayInfo(result.dayInfo || {})
      setHasMyBirthday(typeof result.hasMyBirthday === 'boolean' ? result.hasMyBirthday : null)
      setHasLoaded(true)
    } catch (e: any) {
      if (requestId !== loadRequestRef.current) return
      console.warn('[calendar] 日历数据加载失败', e)
      setLoadError('生日数据暂时没有加载出来，请检查网络后重试。')
    } finally {
      if (requestId === loadRequestRef.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!pendingFriendOpenid) {
      setInviteProfile(null)
      setInviteError('')
      setInviteSendError('')
      return
    }
    let active = true
    setInviteProfile(null)
    setInviteError('')
    setInviteSendError('')
    setInviteLoading(true)
    callApi<FriendInviteProfile>('getFriendInviteProfile', { friendOpenid: pendingFriendOpenid })
      .then(profile => { if (active) setInviteProfile(profile) })
      .catch(error => {
        console.warn('[calendar] 好友邀请资料加载失败', error)
        if (active) setInviteError('好友资料暂时加载失败，请重试。')
      })
      .finally(() => { if (active) setInviteLoading(false) })
    return () => { active = false }
  }, [pendingFriendOpenid, inviteRetry])

  const clearPendingInvite = () => {
    Taro.removeStorageSync('pendingFriendOpenid')
    setPendingFriendOpenid('')
  }

  const sendFriendRequest = async () => {
    if (!pendingFriendOpenid || sendingFriendRequest || !inviteProfile) return
    setSendingFriendRequest(true)
    setInviteSendError('')
    try {
      const result = await sendFriendRequestAndClear<CreateFriendRequestResult>(
        pendingFriendOpenid,
        friendOpenid => callApi<CreateFriendRequestResult>('createFriendRequest', { friendOpenid }),
        clearPendingInvite,
      )
      if (result.status === 'incoming-request') {
        Taro.showToast({ title: '对方也申请了，去好友页审核', icon: 'none' })
        Taro.navigateTo({ url: '/pages/friends/index' })
      } else {
        const messages: Record<CreateFriendRequestResult['status'], string> = {
          pending: '好友申请已发送',
          'already-friend': '你们已经是好友',
          'already-pending': '好友申请已发送，等待对方确认',
          'incoming-request': '对方也申请了，去好友页审核',
        }
        Taro.showToast({ title: messages[result.status], icon: 'success' })
      }
    } catch (error: any) {
      console.warn('[calendar] 发送好友申请失败', error)
      setInviteSendError(error.message || '发送失败，请检查网络后重试。')
    } finally {
      setSendingFriendRequest(false)
    }
  }

  useEffect(() => { load(year, month) }, [year, month, load])

  useDidShow(() => {
    // Returning from the friends page can change the visible relationship set.
    // Refresh only after the first load so the initial lifecycle does not cause
    // a duplicate request alongside the month-loading effect.
    if (hasLoaded) void load(year, month)
    callApi<{ requests: unknown[] }>('getFriendRequests', {})
      .then(result => setFriendRequestCount(result.requests?.length || 0))
      .catch(error => console.warn('[calendar] 好友申请数量暂不可用', error))
  })

  const shiftMonth = (delta: number) => {
    let nextYear = year
    let nextMonth = month + delta
    if (nextMonth < 1) { nextMonth = 12; nextYear -= 1 }
    if (nextMonth > 12) { nextMonth = 1; nextYear += 1 }
    setYear(nextYear)
    setMonth(nextMonth)
    setSelected('')
  }

  const cells = buildMonthGrid(year, month)
  const selectedPeople = getSelectedDayMarks(marks, selected)
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const pretty = (date: string) => {
    const parts = date.split('-')
    return `${parseInt(parts[1], 10)}月${parseInt(parts[2], 10)}日`
  }
  const monthPeople = Object.keys(marks)
    .sort()
    .flatMap(date => (marks[date] || []).map(person => ({ date, ...person })))
  const personCount = monthPeople.length + skipped.length

  return (
    <View className='app-page'>
      <AppTopbar title='生日日历' hint={`本月 · ${month}月`} />
      <View className='app-content'>
        <View className='cal-hero'>
          <View className='cal-hero-copy'>
            <View className='cal-hero-date'>
              <Text className='cal-hero-month'>{month}月</Text>
              <Text className='cal-hero-year'>{year}年</Text>
            </View>
            <Text className='cal-hero-subtitle'>记住每一个重要日子</Text>
          </View>
          <View className='cal-hero-control'>
            <Text className='cal-hero-control-label'>滑动翻月</Text>
            <Text className='cal-round-btn' onClick={() => shiftMonth(1)}>›</Text>
          </View>
        </View>

        {hasLoaded && hasMyBirthday === false && (
          <View className='cal-profile-hint'>
            <Text>还没填写自己的生日</Text>
            <Text className='cal-profile-hint-action' onClick={() => Taro.navigateTo({ url: '/pages/birthday-form/index' })}>去填写 ›</Text>
          </View>
        )}

        <View
          className={`paper-card cal-card ${loading ? 'is-loading' : ''}`}
          onTouchStart={e => {
            const touch = (e as unknown as TouchEventWithPoints).touches?.[0]
            if (touch) setTouchStart({ x: touch.clientX, y: touch.clientY })
          }}
          onTouchEnd={e => {
            if (!touchStart) return
            const touch = (e as unknown as TouchEventWithPoints).changedTouches?.[0]
            if (!touch) return
            const dx = touch.clientX - touchStart.x
            const dy = touch.clientY - touchStart.y
            setTouchStart(null)
            if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
              shiftMonth(dx < 0 ? 1 : -1)
            }
          }}
        >
          <View className='cal-week'>
            {WEEK.map(day => <Text className='cal-week-cell' key={day}>{day}</Text>)}
          </View>
          <View className='cal-grid'>
            {cells.map(cell => {
              const dayOfWeek = new Date(cell.date.replace(/-/g, '/')).getDay()
              const hasBirthday = Boolean(marks[cell.key]?.length)
              return (
                <View
                  key={cell.key}
                  className={`cal-cell ${cell.inMonth ? '' : 'cal-dim'} ${dayOfWeek === 0 || dayOfWeek === 6 ? 'cal-weekend' : ''} ${cell.date === todayStr ? 'cal-today' : ''} ${cell.date === selected ? 'cal-selected' : ''}`}
                  onClick={() => cell.inMonth && setSelected(cell.date)}
                >
                  <Text className='cal-day'>{cell.day}</Text>
                  {dayInfo[cell.key]?.festival
                    ? <Text className='cal-festival-label'>{dayInfo[cell.key].festival}</Text>
                    : dayInfo[cell.key]?.solarTerm
                      ? <Text className='cal-festival-label'>{dayInfo[cell.key].solarTerm}</Text>
                      : dayInfo[cell.key]?.lunarDay
                        ? <Text className='cal-lunar-label'>{dayInfo[cell.key].lunarDay}</Text>
                        : null}
                  {hasBirthday && <View className='cal-dot' />}
                </View>
              )
            })}
          </View>
        </View>

        {pendingFriendOpenid && (
          <View className='paper-card cal-invite'>
            <Text className='cal-invite-title'>好友邀请</Text>
            <View className='cal-invite-profile'>
              {inviteProfile?.avatar
                ? <Image className='cal-invite-avatar' src={inviteProfile.avatar} mode='aspectFill' />
                : <Text className='cal-invite-avatar'>{friendInitial(friendDisplayName('', inviteProfile?.displayName))}</Text>}
              <View className='cal-invite-meta'>
                <Text className='cal-invite-name'>{inviteLoading ? '正在读取邀请人…' : friendDisplayName('', inviteProfile?.displayName)}</Text>
                {inviteProfile && <Text className='cal-invite-id'>{inviteProfile.maskedIdentity}</Text>}
              </View>
            </View>
            <Text className='cal-invite-copy'>发送好友申请后，对方确认才能成为好友。你的生日不会因扫码自动分享。</Text>
            {inviteError && <Text className='cal-invite-error'>{inviteError}</Text>}
            {inviteSendError && <Text className='cal-invite-error'>{inviteSendError}</Text>}
            {inviteError
              ? <View className='secondary-btn cal-invite-retry' onClick={() => setInviteRetry(value => value + 1)}>重新加载邀请资料</View>
              : inviteProfile && <View className={`primary-btn ${sendingFriendRequest ? 'is-loading' : ''}`} onClick={() => void sendFriendRequest()}>
                {sendingFriendRequest ? '发送中…' : '发送好友申请'}
              </View>}
            <View className='secondary-btn cal-invite-cancel' onClick={clearPendingInvite}>取消</View>
          </View>
        )}

        {loading && <Text className='cal-loading-card'>正在加载生日…</Text>}

        {selected && (
          <View className='cal-selected-panel'>
            <View className='cal-panel-head'>
              <Text className='cal-panel-title'>{pretty(selected)} 的寿星</Text>
              <Text className='cal-panel-count'>{selectedPeople.length} 位</Text>
            </View>
            {selectedPeople.length === 0 && (
              <Text className='cal-empty'>
                {loadError ? '数据暂不可用，请重试加载' : loading ? '正在加载生日…' : '这一天还没有人过生日'}
              </Text>
            )}
            {selectedPeople.map((person, index) => {
              const name = friendDisplayName('', person.displayName)
              return (
                <View className='cal-person' key={`${person.displayName}-${index}`}>
                  {person.avatar
                    ? <Image className='cal-avatar' src={person.avatar} mode='aspectFill' />
                    : <Text className='cal-avatar'>{friendInitial(name)}</Text>}
                  <View className='cal-person-main'>
                    <Text className='cal-name'>{name}</Text>
                    <Text className='cal-subtitle'>{person.label}</Text>
                  </View>
                  <Text className='cal-label'>寿星</Text>
                </View>
              )
            })}
          </View>
        )}

        <View className='paper-card cal-summary'>
          <View className='cal-panel-head'>
            <Text className='cal-panel-title'>本月寿星</Text>
            <Text className='cal-panel-count'>
              {loading ? '加载中' : loadError ? '暂不可用' : `${personCount} 位`}
            </Text>
          </View>
          {loadError && (
            <View className='cal-load-error'>
              <Text className='cal-load-error-copy'>{loadError}</Text>
              <View className='secondary-btn cal-retry' onClick={() => void load(year, month)}>重新加载</View>
            </View>
          )}
          {hasLoaded && personCount === 0 && (
            <View className='cal-empty-box'>
              <Text className='cal-empty-icon'>✦</Text>
              <View>
                <Text className='cal-empty-title'>这个月还没有寿星</Text>
                <Text className='cal-empty-copy'>添加自己的生日或邀请朋友，日历就会热闹起来</Text>
              </View>
            </View>
          )}
          {hasLoaded && personCount === 0 && (
            <View className='primary-btn cal-empty-action' onClick={() => Taro.navigateTo({ url: '/pages/birthday-form/index' })}>
              记录我的生日
            </View>
          )}
          {monthPeople.map(person => {
            const name = friendDisplayName('', person.displayName)
            return (
              <View className='cal-person' key={`${person.date}-${person.displayName}`}>
                {person.avatar
                  ? <Image className='cal-avatar' src={person.avatar} mode='aspectFill' />
                  : <Text className='cal-avatar'>{friendInitial(name)}</Text>}
                <View className='cal-person-main'>
                  <Text className='cal-name'>{name}</Text>
                  <Text className='cal-subtitle'>{pretty(person.date)} · {person.label}</Text>
                </View>
                <Text className='cal-label'>{person.label}</Text>
              </View>
            )
          })}
          {skipped.map((person, index) => {
            const name = friendDisplayName('', person.displayName)
            return (
              <View className='cal-person' key={`skipped-${index}`}>
                <Text className='cal-avatar'>{friendInitial(name)}</Text>
                <View className='cal-person-main'>
                  <Text className='cal-name'>{name}</Text>
                  <Text className='cal-subtitle'>今年暂不显示日期</Text>
                </View>
                <Text className='cal-label'>{person.label}</Text>
              </View>
            )
          })}
        </View>

        <View className='cal-actions'>
          <View className='primary-btn cal-friends-action' onClick={() => Taro.navigateTo({ url: '/pages/friends/index' })}>
            <Text>好友</Text>
            {friendRequestBadge(friendRequestCount) && <Text className='cal-request-badge'>{friendRequestBadge(friendRequestCount)}</Text>}
          </View>
          <View className='secondary-btn' onClick={() => Taro.navigateTo({ url: '/pages/mine/index' })}>我的生日</View>
        </View>
      </View>
    </View>
  )
}
