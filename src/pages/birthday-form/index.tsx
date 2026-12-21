import { useState, useEffect } from 'react'
import { View, Text, Input, Picker, Radio, RadioGroup, Label, Image, Button } from '@tarojs/components'
import Taro from '@tarojs/taro'
import AppTopbar from '../../components/AppTopbar'
import { callApi, BirthdayRecord } from '../../services/api'

type ProfileChoice = 'pending' | 'wechat' | 'manual'

// 交互：首次填写和修改资料时，都先明确选择资料来源。
export default function BirthdayFormPage() {
  const now = new Date()
  const [displayName, setDisplayName] = useState('')
  const [avatar, setAvatar] = useState('')
  const [avatarValue, setAvatarValue] = useState('')
  const [profileChoice, setProfileChoice] = useState<ProfileChoice>('pending')
  const [profileLoading, setProfileLoading] = useState(false)
  const [avatarPrompt, setAvatarPrompt] = useState('')
  const [celebrate, setCelebrate] = useState<'solar' | 'lunar'>('solar')
  const [birthDate, setBirthDate] = useState('2000-01-01')
  const [saving, setSaving] = useState(false)
  const [hasBirthday, setHasBirthday] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [birthdayLoading, setBirthdayLoading] = useState(true)
  const [birthdayLoadError, setBirthdayLoadError] = useState(false)

  const loadExistingBirthday = () => {
    setBirthdayLoading(true)
    setBirthdayLoadError(false)
    callApi<BirthdayRecord | null>('getMyBirthday').then(rec => {
      if (!rec) return
      setHasBirthday(true)
      setDisplayName(rec.displayName === '微信用户' ? '' : rec.displayName)
      setAvatar(rec.avatar || '')
      setAvatarValue(rec.avatarFileId || rec.avatar || '')
      setCelebrate(rec.type)
      if (rec.birthSolarDate) setBirthDate(rec.birthSolarDate)
      else if (rec.type === 'solar' && rec.solarDate) setBirthDate(rec.solarDate)
    }).catch(() => {
      setBirthdayLoadError(true)
    }).finally(() => setBirthdayLoading(false))
  }

  useEffect(() => {
    loadExistingBirthday()
  }, [])

  const handleChooseAvatar = async (event: any) => {
    setAvatarPrompt('')
    const localPath = typeof event?.detail?.avatarUrl === 'string' ? event.detail.avatarUrl : ''
    if (!localPath) {
      setAvatarPrompt('没有选中头像，请重新点击“选择微信头像”')
      Taro.showToast({ title: '没有选中头像，请重试', icon: 'none' })
      return
    }
    if (profileLoading) {
      return
    }
    setAvatar(localPath)
    setProfileLoading(true)
    try {
      const result = await Taro.cloud.uploadFile({
        cloudPath: `avatars/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`,
        filePath: localPath,
      })
      if (!result.fileID) throw new Error('头像上传失败')
      setAvatarValue(result.fileID)
      setProfileChoice('wechat')
      Taro.showToast({ title: '已使用微信头像', icon: 'success' })
    } catch (e: any) {
      setProfileChoice('manual')
      setAvatar('')
      setAvatarValue('')
      Taro.showToast({ title: e.message || '头像上传失败，请重试', icon: 'none' })
    } finally {
      setProfileLoading(false)
    }
  }

  const handleAvatarError = () => {
    setAvatarPrompt('当前微信版本暂不支持头像选择，请更新微信后重试；也可以直接填写名字')
    Taro.showToast({ title: '头像选择未完成，可直接填写名字', icon: 'none' })
  }

  const chooseManual = () => {
    if (profileLoading) return
    setProfileChoice('manual')
    setAvatar('')
    setAvatarValue('')
  }

  const performSave = async () => {
    if (saving) return
    if (!displayName.trim()) {
      Taro.showToast({ title: '请先填写名字', icon: 'none' })
      return
    }
    setSaving(true)
    try {
      await callApi('submitBirthday', { displayName: displayName.trim(), avatar: avatarValue || avatar, celebrate, birthDate })
      Taro.showToast({ title: '已保存', icon: 'success' })
      setTimeout(() => Taro.reLaunch({ url: '/pages/calendar/index' }), 800)
    } catch (e: any) {
      Taro.showToast({ title: e.message || '保存失败', icon: 'none' })
    } finally {
      setSaving(false)
    }
  }

  const save = () => {
    if (saving) return
    if (birthdayLoading || birthdayLoadError) {
      Taro.showToast({ title: '请先重新加载生日资料', icon: 'none' })
      return
    }
    if (!displayName.trim()) {
      Taro.showToast({ title: '请先填写名字', icon: 'none' })
      return
    }
    void performSave()
  }

  const removeBirthday = () => {
    if (saving || deleting) return
    Taro.showModal({
      title: '删除我的生日',
      content: '删除后，你的生日将从好友日历中移除，且无法撤销。确定删除吗？',
      confirmText: '删除',
      confirmColor: '#e56b5d',
      cancelText: '保留',
      success: async result => {
        if (!result.confirm) return
        setDeleting(true)
        try {
          await callApi('deleteBirthday')
          Taro.showToast({ title: '生日已删除', icon: 'success' })
          setTimeout(() => Taro.reLaunch({ url: '/pages/calendar/index' }), 800)
        } catch (e: any) {
          Taro.showToast({ title: e.message || '删除失败，请重试', icon: 'none' })
        } finally {
          setDeleting(false)
        }
      },
    })
  }

  return (
    <View className='app-page'>
      <AppTopbar title='填写生日' hint='仅自己可见' />
      <View className='app-content'>
        {birthdayLoading && (
          <View className='paper-card form-load-state'>
            <Text>正在读取已有生日资料…</Text>
          </View>
        )}
        {birthdayLoadError && (
          <View className='paper-card form-load-error'>
            <Text>生日资料暂时无法读取。为避免覆盖已有信息，请先重新加载。</Text>
            <View className='secondary-btn form-load-retry' onClick={() => loadExistingBirthday()}>重新加载</View>
          </View>
        )}
        {!birthdayLoading && !birthdayLoadError && <>
        <View className='paper-card profile-consent'>
          <View className='profile-consent-head'>
            {avatar
              ? <Image className='profile-avatar' src={avatar} mode='aspectFill' />
              : <View className='profile-avatar profile-avatar-empty'>?</View>}
            <View className='profile-consent-copy'>
              <Text className='profile-consent-title'>设置头像（可选）</Text>
              <Text className='profile-consent-subtitle'>点击按钮选择微信头像；不设置也可以继续填写生日</Text>
            </View>
          </View>
          {profileChoice === 'pending' && (
            <View className='profile-consent-actions'>
              <Button
                className={`primary-btn profile-consent-btn ${profileLoading ? 'is-loading' : ''}`}
                openType='chooseAvatar'
                disabled={profileLoading}
                onChooseAvatar={handleChooseAvatar}
                onError={handleAvatarError}
              >
                {profileLoading ? '正在保存头像…' : '选择微信头像'}
              </Button>
              <View className='secondary-btn profile-consent-btn' onClick={chooseManual}>暂不设置头像</View>
            </View>
          )}
          {profileChoice === 'pending' && avatarPrompt && <Text className='profile-consent-status'>{avatarPrompt}</Text>}
          {profileChoice === 'wechat' && <Text className='profile-consent-status'>头像已设置。名字请在下方填写，也可以从键盘中选择微信昵称</Text>}
          {profileChoice === 'manual' && <Text className='profile-consent-status profile-consent-status-muted'>已跳过头像设置，名字请在下方填写</Text>}
        </View>

        <View className='paper-card form-card'>
          <Text className='form-label'>你的名字</Text>
          <Input type='nickname' className='form-input' value={displayName} maxlength={20} placeholder='请输入名字，也可以选择微信昵称' onInput={e => setDisplayName(e.detail.value)} />
        </View>
        <View className='paper-card form-card'>
          <Text className='form-label'>出生日期（阳历）</Text>
          <Picker mode='date' fields='day' value={birthDate} end={`${now.getFullYear()}-12-31`} start='1900-01-01' onChange={e => setBirthDate(e.detail.value)}>
            <View className='form-picker'>{birthDate}</View>
          </Picker>
          <Text className='form-tip'>按身份证上的日期选</Text>
        </View>
        <View className='paper-card form-card'>
          <Text className='form-label'>你过哪种生日？</Text>
          <RadioGroup onChange={e => setCelebrate(e.detail.value as 'solar' | 'lunar')}>
            <Label className='form-radio'><Radio value='lunar' checked={celebrate === 'lunar'} /> 农历（每年对应阳历日期会浮动）</Label>
            <Label className='form-radio'><Radio value='solar' checked={celebrate === 'solar'} /> 阳历（每年固定同一天）</Label>
          </RadioGroup>
          <Text className='form-tip'>
            {celebrate === 'lunar' ? '将自动换算为农历生日，每年按农历计算' : '按你填的阳历日期过，每年相同'}
          </Text>
        </View>
        <View className={`primary-btn form-save ${saving ? 'is-loading' : ''}`} onClick={save}>{saving ? '保存中…' : '保存生日'}</View>
        {hasBirthday && <View className={`form-delete ${deleting ? 'is-loading' : ''}`} onClick={removeBirthday}>{deleting ? '删除中…' : '删除我的生日'}</View>}
        </>}
      </View>
    </View>
  )
}
