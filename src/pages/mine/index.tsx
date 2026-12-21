import { useEffect, useState } from 'react'
import { View, Text, Image } from '@tarojs/components'
import Taro from '@tarojs/taro'
import AppTopbar from '../../components/AppTopbar'
import { callApi, BirthdayRecord } from '../../services/api'
import { formatBirthday } from '../../utils/birthday'
import { friendInitial } from '../../utils/friend-display'

export default function MinePage() {
  const [rec, setRec] = useState<BirthdayRecord | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState(false)

  const loadBirthday = () => {
    setLoaded(false)
    setLoadError(false)
    callApi<BirthdayRecord | null>('getMyBirthday')
      .then(setRec)
      .catch(() => {
        setRec(null)
        setLoadError(true)
      })
      .finally(() => setLoaded(true))
  }

  useEffect(() => {
    loadBirthday()
  }, [])

  const goEdit = () => Taro.redirectTo({ url: '/pages/birthday-form/index' })

  return (
    <View className='app-page'>
      <AppTopbar title='我的生日' hint='仅自己可见' />
      <View className='app-content'>
      {!loaded && <View className='paper-card mine-card is-loading'><Text>正在读取你的生日…</Text></View>}
      {loaded && loadError && (
        <View className='paper-card mine-card mine-load-error'>
          <Text>生日信息暂时无法加载，请检查网络后重试</Text>
          <View className='primary-btn mine-retry' onClick={loadBirthday}>重试</View>
        </View>
      )}
      {loaded && !loadError && !rec && (
        <View className='paper-card mine-card' onClick={goEdit}>
          <Text className='mine-empty'>还没有填写生日{`\n`}点击这里去填写</Text>
        </View>
      )}
      {rec && (
        <View className='paper-card mine-card'>
          {rec.avatar
            ? <Image className='mine-avatar' src={rec.avatar} mode='aspectFill' />
            : <View className='mine-avatar mine-avatar-fallback'>{friendInitial(rec.displayName)}</View>}
          <Text className='mine-name'>{rec.displayName}</Text>
          <Text className='mine-birthday'>{formatBirthday(rec)}</Text>
          {rec.thisYear && (
            <Text className='mine-thisyear'>
              {rec.thisYear.skipped ? '今年不过（闰月）' : `今年生日：${rec.thisYear.date}`}
            </Text>
          )}
          <View className='primary-btn mine-edit' onClick={goEdit}>修改生日</View>
        </View>
      )}
      </View>
    </View>
  )
}
