/** 将云文件 ID 转成当前可访问的临时地址；普通网络地址保持不变。 */
async function resolveAvatar(cloud, avatar) {
  const value = typeof avatar === 'string' ? avatar.trim() : ''
  if (!value || !value.startsWith('cloud://')) return value
  if (!cloud || typeof cloud.getTempFileURL !== 'function') return ''
  try {
    const result = await cloud.getTempFileURL({ fileList: [value] })
    const item = result && Array.isArray(result.fileList) ? result.fileList[0] : null
    return item && typeof item.tempFileURL === 'string' && (!item.status || item.status === 0)
      ? item.tempFileURL
      : ''
  } catch (err) {
    console.warn('[avatar] getTempFileURL failed:', err && err.message)
    return ''
  }
}

module.exports = { resolveAvatar }
