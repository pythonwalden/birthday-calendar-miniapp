import { useState } from 'react'
import { View, Text, Image } from '@tarojs/components'
import Taro from '@tarojs/taro'
import AppTopbar from '../../components/AppTopbar'
import { callApi } from '../../services/api'
import { extractTempFilePath, extractTempFileUrl } from '../../utils/qrcode'
import { withTimeout } from '../../utils/async'
import { downloadCloudFile } from '../../utils/cloud-file'

export default function QrcodePage() {
  const [img, setImg] = useState('')
  const [busy, setBusy] = useState(false)
  const [fileID, setFileID] = useState('')
  const [saving, setSaving] = useState(false)

  const downloadCloudImage = async (cloudFileID: string) => {
    // 真机优先走原生 wx.cloud，开发者工具再使用临时 URL 兜底。
    const nativeCloud = (globalThis as any).wx?.cloud
    if (nativeCloud && typeof nativeCloud.downloadFile === 'function') {
      return extractTempFilePath(await withTimeout(
        downloadCloudFile(nativeCloud, cloudFileID),
        15000,
        '二维码下载超时，请稍后重试',
      ))
    }

    const urlResult = await withTimeout(
      Taro.cloud.getTempFileURL({ fileList: [cloudFileID] }),
      15000,
      '二维码链接获取超时，请稍后重试',
    )
    const url = extractTempFileUrl(urlResult)
    return extractTempFilePath(await withTimeout(
      Taro.downloadFile({ url }),
      15000,
      '二维码下载超时，请稍后重试',
    ))
  }

  const performGenerate = async () => {
    if (busy) return
    setBusy(true)
    try {
      const result = await withTimeout(
        callApi<{ fileID: string }>('getQrcode'),
        15000,
        '二维码服务响应超时，请稍后重试',
      )
      setFileID(result.fileID)
      setImg(await downloadCloudImage(result.fileID))
    } catch (e: any) {
      Taro.showToast({ title: e.message || '生成失败，请重试', icon: 'none' })
    } finally {
      setBusy(false)
    }
  }

  const generate = () => {
    if (busy) return
    void performGenerate()
  }

  const save = async () => {
    if (!fileID || saving) return
    setSaving(true)
    try {
      const filePath = await downloadCloudImage(fileID)
      await Taro.authorize({ scope: 'scope.writePhotosAlbum' })
      await Taro.saveImageToPhotosAlbum({ filePath })
      Taro.showToast({ title: '已保存到相册', icon: 'success' })
    } catch (e: any) {
      const errorMessage = String(e?.errMsg || e?.message || '')
      if (/auth|authorize|permission|scope\.writePhotosAlbum/i.test(errorMessage)) {
        Taro.showModal({
          title: '需要相册权限',
          content: '请允许保存图片到相册。如果刚才选择了拒绝，请点“去设置”开启权限后再试。',
          confirmText: '去设置',
          cancelText: '稍后',
          success: result => { if (result.confirm) Taro.openSetting({}) },
        })
      } else {
        const detail = errorMessage
          .replace(/^.*?:fail\s*/i, '')
          .replace(/\s+/g, ' ')
          .slice(0, 120)
        Taro.showModal({
          title: '保存未完成',
          content: detail ? `保存失败原因：${detail}` : '图片保存失败，请检查网络和相册空间后重试。',
          showCancel: false,
        })
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <View className='app-page'>
      <AppTopbar title='我的好友码' hint='分享给朋友' />
      <View className='app-content'>
        <View className='paper-card qr-wrap'>
          <View className='qr-box'>
            {img
              ? <Image className='qr-img' src={img} mode='aspectFit' />
              : <View className={`qr-placeholder ${busy ? 'is-loading' : ''}`}>{busy ? '二维码生成中…' : '点击下方生成二维码'}</View>}
          </View>
          <Text className='qr-title'>扫码添加好友</Text>
          <View className='qr-copy'>
            <Text>保存二维码图片，发给朋友</Text>
            <Text>对方扫码后会先向你发送申请，你可在好友页确认是谁，再选择接受或拒绝</Text>
          </View>
          <View className={`primary-btn ${busy ? 'is-loading' : ''}`} onClick={generate}>
            {busy ? '生成中…' : img ? '重新生成' : '生成我的好友码'}
          </View>
          {img && <View className={`secondary-btn qr-secondary ${saving ? 'is-loading' : ''}`} onClick={() => void save()}>
            {saving ? '保存中…' : '保存到相册'}
          </View>}
        </View>
        <Text className='qr-tip'>二维码加载失败时，可点击重新生成</Text>
      </View>
    </View>
  )
}
