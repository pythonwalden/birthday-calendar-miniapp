import { PropsWithChildren, useRef } from 'react'
import { useDidShow, useLaunch } from '@tarojs/taro'
import Taro from '@tarojs/taro'
import { CLOUD_ENV } from './config'
import { callApi } from './services/api'
import { entryKey, getEntryErrorMessage, getEntryScene, resolveEntry, shouldHandleWarmEntry, shouldSkipEntry } from './utils/entry'
import './app.css'

function App({ children }: PropsWithChildren) {
  const launched = useRef(false)
  const processingEntry = useRef('')

  const handleEntry = async (options: ReturnType<typeof Taro.getLaunchOptionsSync> | undefined) => {
    const scene = getEntryScene(options)
    const key = entryKey(scene)
    if (key && shouldSkipEntry(key, processingEntry.current)) return
    if (key) processingEntry.current = key
    const decision = resolveEntry(scene)
    if (decision.pendingFriendOpenid) Taro.setStorageSync('pendingFriendOpenid', decision.pendingFriendOpenid)
    else Taro.removeStorageSync('pendingFriendOpenid')

    try {
      // 初始化只建立当前用户档案，不再从旧版纯 OpenID scene 隐式归入他人生日册。
      await callApi('init', { invitedBy: '' })
      if (decision.redirectAfterInit) await Taro.reLaunch({ url: decision.destination })
    } catch (e: unknown) {
      const message = getEntryErrorMessage(e)
      Taro.showToast({ title: message, icon: 'none' })
    } finally {
      if (key && processingEntry.current === key) processingEntry.current = ''
    }
  }

  useLaunch(() => {
    if (!CLOUD_ENV || CLOUD_ENV === 'your-env-id') {
      console.warn('[app] CLOUD_ENV 未配置，云能力不可用')
      return
    }
    try {
      Taro.cloud.init({ env: CLOUD_ENV, traceUser: true })
      launched.current = true
      void handleEntry(Taro.getLaunchOptionsSync())
    } catch (e) {
      console.warn('[app] 云服务初始化失败，保留日历浏览页面', e)
      Taro.showToast({ title: '云服务暂不可用，日历仍可浏览', icon: 'none' })
    }
  })

  useDidShow(options => {
    if (!launched.current || !shouldHandleWarmEntry(options)) return
    void handleEntry(options)
  })

  return children as any
}

export default App
