import { useState, useCallback } from 'react'
import { View, Text, Input, Image } from '@tarojs/components'
import Taro, { useDidShow, usePullDownRefresh } from '@tarojs/taro'
import AppTopbar from '../../components/AppTopbar'
import { callApi, FriendsResult, FriendInfo, FriendRequestInfo, FriendRequestsResult, RespondFriendRequestResult, UpdateFriendRemarkResult } from '../../services/api'
import { formatFriendBirthday } from '../../utils/birthday'
import { friendDisplayName, friendInitial, removeFriend, replaceFriendRemark } from '../../utils/friend-display'
import { friendRequestDisplayName, removeFriendRequest, respondToFriendRequestAndRemove } from '../../utils/friend-request'

export default function FriendsPage() {
  const [friends, setFriends] = useState<FriendsResult['friends']>([])
  const [loading, setLoading] = useState(true)
  const [editingFriend, setEditingFriend] = useState<FriendInfo | null>(null)
  const [remarkDraft, setRemarkDraft] = useState('')
  const [savingRemark, setSavingRemark] = useState(false)
  const [deletingFriendOpenid, setDeletingFriendOpenid] = useState('')
  const [requests, setRequests] = useState<FriendRequestInfo[]>([])
  const [requestsLoading, setRequestsLoading] = useState(true)
  const [requestsError, setRequestsError] = useState('')
  const [respondingRequestIds, setRespondingRequestIds] = useState<string[]>([])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const result = await callApi<FriendsResult>('getFriends', {})
      setFriends(result.friends || [])
    } catch (e: any) {
      Taro.showToast({ title: e.message || '加载失败', icon: 'none' })
    } finally {
      setLoading(false)
    }
  }, [])

  const loadRequests = useCallback(async () => {
    setRequestsLoading(true)
    setRequestsError('')
    try {
      const result = await callApi<FriendRequestsResult>('getFriendRequests', {})
      setRequests(result.requests || [])
    } catch (error) {
      console.warn('[friends] 好友申请加载失败', error)
      setRequestsError('好友申请暂时无法加载，请检查网络后重试。')
    } finally {
      setRequestsLoading(false)
    }
  }, [])

  useDidShow(() => {
    void load()
    void loadRequests()
  })

  usePullDownRefresh(() => {
    void Promise.all([load(), loadRequests()]).finally(() => Taro.stopPullDownRefresh())
  })

  const respondToRequest = async (requestId: string, decision: 'accept' | 'reject') => {
    if (respondingRequestIds.includes(requestId)) return
    setRespondingRequestIds(current => current.includes(requestId) ? current : [...current, requestId])
    try {
      await respondToFriendRequestAndRemove<RespondFriendRequestResult>(
        requestId,
        decision,
        (id, choice) => callApi<RespondFriendRequestResult>('respondFriendRequest', { requestId: id, decision: choice }),
        id => setRequests(current => removeFriendRequest(current, id)),
      )
      Taro.showToast({ title: decision === 'accept' ? '已接受好友申请' : '已拒绝好友申请', icon: 'success' })
      if (decision === 'accept') await load()
      await loadRequests()
    } catch (error: any) {
      Taro.showToast({ title: error.message || '处理失败，请重试', icon: 'none' })
    } finally {
      setRespondingRequestIds(current => current.filter(id => id !== requestId))
    }
  }

  const openRemarkEditor = (friend: FriendInfo) => {
    if (savingRemark || deletingFriendOpenid) return
    setEditingFriend(friend)
    setRemarkDraft(friend.remark || '')
  }

  const closeRemarkEditor = () => {
    if (savingRemark || deletingFriendOpenid) return
    setEditingFriend(null)
    setRemarkDraft('')
  }

  const performSaveRemark = async () => {
    if (!editingFriend || savingRemark || deletingFriendOpenid) return
    setSavingRemark(true)
    try {
      const result = await callApi<UpdateFriendRemarkResult>('updateFriendRemark', {
        friendOpenid: editingFriend.friendOpenid,
        remark: remarkDraft,
      })
      setFriends(current => replaceFriendRemark(current, editingFriend.friendOpenid, result.remark))
      setEditingFriend(null)
      setRemarkDraft('')
      Taro.showToast({ title: result.remark ? '备注已保存' : '备注已清除', icon: 'success' })
    } catch (e: any) {
      Taro.showToast({ title: e.message || '保存失败，请重试', icon: 'none' })
    } finally {
      setSavingRemark(false)
    }
  }

  const saveRemark = () => {
    if (!editingFriend || savingRemark || deletingFriendOpenid) return
    void performSaveRemark()
  }

  const performDeleteFriend = (friend: FriendInfo) => {
    setDeletingFriendOpenid(friend.friendOpenid)
    void callApi('deleteFriend', { friendOpenid: friend.friendOpenid })
      .then(() => {
        setFriends(current => removeFriend(current, friend.friendOpenid))
        setEditingFriend(null)
        setRemarkDraft('')
        Taro.showToast({ title: '已删除好友', icon: 'success' })
      })
      .catch((e: any) => {
        Taro.showToast({ title: e.message || '删除失败，请重试', icon: 'none' })
      })
      .finally(() => setDeletingFriendOpenid(''))
  }

  const deleteFriend = () => {
    if (!editingFriend || savingRemark || deletingFriendOpenid) return
    const friend = editingFriend
    Taro.showModal({
      title: '删除好友',
      content: '删除后，你将不再看到对方的生日；对方仍可以看到你的生日。确定删除吗？',
      confirmText: '删除',
      confirmColor: '#e76f51',
      success: result => {
        if (!result.confirm) return
        performDeleteFriend(friend)
      },
    })
  }

  return (
    <View className='app-page'>
      <AppTopbar title='我的好友' hint={`${friends.length} 位好友${requests.length ? ` · ${requests.length} 条待处理` : ''}`} />
      <View className='app-content'>
        <Text className='fr-meta'>备注仅自己可见 · 点击好友即可修改</Text>
        <View className='paper-card fr-requests'>
          <View className='fr-requests-head'>
            <Text className='fr-requests-title'>好友申请</Text>
            <Text className='fr-requests-count'>{requests.length} 条待处理</Text>
          </View>
          {requestsLoading && <Text className='fr-loading'>正在读取好友申请…</Text>}
          {!requestsLoading && requestsError && (
            <View className='fr-request-error'>
              <Text>{requestsError}</Text>
              <Text className='fr-request-retry' onClick={() => void loadRequests()}>重新加载</Text>
            </View>
          )}
          {!requestsLoading && !requestsError && requests.length === 0 && (
            <Text className='fr-empty'>暂时没有新的好友申请</Text>
          )}
          {!requestsLoading && requests.map(request => {
            const name = friendRequestDisplayName(request.displayName)
            const busy = respondingRequestIds.includes(request.requestId)
            return (
              <View className='fr-request' key={request.requestId}>
                {request.avatar
                  ? <Image className='fr-avatar' src={request.avatar} mode='aspectFill' />
                  : <Text className='fr-avatar'>{friendInitial(name)}</Text>}
                <View className='fr-request-copy'>
                  <Text className='fr-request-name'>{name} 想添加你</Text>
                  <Text className='fr-request-id'>{request.maskedIdentity}</Text>
                </View>
                <View className='fr-request-actions'>
                  <Text className={`fr-request-reject ${busy ? 'is-loading' : ''}`} onClick={() => void respondToRequest(request.requestId, 'reject')}>拒绝</Text>
                  <Text className={`fr-request-accept ${busy ? 'is-loading' : ''}`} onClick={() => void respondToRequest(request.requestId, 'accept')}>
                    {busy ? '处理中…' : '接受'}
                  </Text>
                </View>
              </View>
            )
          })}
        </View>
        <View className='paper-card fr-list'>
          {loading && <Text className='fr-loading'>正在读取好友…</Text>}
          {!loading && friends.length === 0 && (
            <Text className='fr-empty'>还没有好友，生成好友码分享给朋友吧</Text>
          )}
          {friends.map(friend => {
            const name = friendDisplayName('', friend.displayName)
            return (
              <View className='fr-person' key={friend.friendOpenid} onClick={() => openRemarkEditor(friend)}>
                {friend.avatar
                  ? <Image className='fr-avatar' src={friend.avatar} mode='aspectFill' />
                  : <Text className='fr-avatar'>{friendInitial(name)}</Text>}
                <View className='fr-copy'>
                  <Text className='fr-name'>{name}</Text>
                  <Text className='fr-birthday'>{formatFriendBirthday(friend.thisYear)}</Text>
                </View>
                <Text className={`fr-remark ${friend.remark ? '' : 'is-empty'}`}>
                  {friend.remark || '添加备注'}
                </Text>
                <Text className='fr-arrow'>›</Text>
              </View>
            )
          })}
          {editingFriend && (
            <View className='fr-editor' onClick={e => e.stopPropagation()}>
              <View className='fr-editor-head'>
                <Text>给“{friendDisplayName('', editingFriend.displayName)}”备注</Text>
                <Text className='fr-editor-count'>{Array.from(remarkDraft).length}/20</Text>
              </View>
              <Input
                className='fr-editor-input'
                value={remarkDraft}
                maxlength={20}
                focus
                placeholder='例如：大学同学、阿北'
                onInput={e => setRemarkDraft(e.detail.value)}
              />
              <View className='fr-editor-actions'>
                <Text className='fr-editor-delete' onClick={deleteFriend}>删除好友</Text>
                <Text className='fr-editor-cancel' onClick={closeRemarkEditor}>取消</Text>
                <Text className={savingRemark ? 'is-loading' : ''} onClick={saveRemark}>
                  {savingRemark ? '保存中…' : deletingFriendOpenid ? '删除中…' : '保存'}
                </Text>
              </View>
            </View>
          )}
        </View>
        <View className='primary-btn fr-btn' onClick={() => Taro.navigateTo({ url: '/pages/qrcode/index' })}>
          生成我的好友码
      </View>
      <Text className='fr-tip'>朋友扫码发送申请后，你可以先查看对方资料，再决定是否接受</Text>
      </View>
    </View>
  )
}
