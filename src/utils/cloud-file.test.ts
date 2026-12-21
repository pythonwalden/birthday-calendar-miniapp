import { downloadCloudFile } from './cloud-file'

test('通过原生云文件接口下载并返回临时路径', async () => {
  const api = {
    downloadFile: ({ success }: any) => success({ tempFilePath: '/tmp/qr.png' }),
  }
  await expect(downloadCloudFile(api, 'cloud://qr.png')).resolves.toEqual({ tempFilePath: '/tmp/qr.png' })
})

test('原生云文件接口失败时向上抛出错误', async () => {
  const api = {
    downloadFile: ({ fail }: any) => fail({ errMsg: 'download failed' }),
  }
  await expect(downloadCloudFile(api, 'cloud://qr.png')).rejects.toMatchObject({ errMsg: 'download failed' })
})
