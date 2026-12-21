import React from 'react'
import Taro from '@tarojs/taro'
import BirthdayFormPage from './index'
import { callApi } from '../../services/api'

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: jest.fn(),
  useEffect: jest.fn(),
}))
jest.mock('@tarojs/components', () => ({
  View: 'View', Text: 'Text', Input: 'Input', Picker: 'Picker', Radio: 'Radio',
  RadioGroup: 'RadioGroup', Label: 'Label', Image: 'Image', Button: 'Button',
}))
jest.mock('@tarojs/taro', () => ({
  __esModule: true,
  default: { showModal: jest.fn(), showToast: jest.fn(), reLaunch: jest.fn(), cloud: { uploadFile: jest.fn() } },
}))
jest.mock('../../components/AppTopbar', () => () => null)
jest.mock('../../services/api', () => ({ callApi: jest.fn() }))

let hookValues: unknown[]
let hookIndex: number
let effects: Array<() => unknown>

function findByClass(node: any, className: string): any {
  if (!node || typeof node !== 'object') return null
  if (typeof node.props?.className === 'string' && node.props.className.split(/\s+/).includes(className)) return node
  const children = node.props?.children
  for (const child of Array.isArray(children) ? children : [children]) {
    const found = findByClass(child, className)
    if (found) return found
  }
  return null
}

function renderForm(values?: unknown[]) {
  if (values) hookValues = values.slice()
  hookIndex = 0
  effects = []
  ;(React.useState as jest.Mock).mockImplementation((initial: unknown) => {
    const index = hookIndex++
    if (hookValues[index] === undefined) hookValues[index] = initial
    return [hookValues[index], (next: unknown) => {
      hookValues[index] = typeof next === 'function'
        ? (next as (value: unknown) => unknown)(hookValues[index])
        : next
    }]
  })
  ;(React.useEffect as jest.Mock).mockImplementation(effect => { effects.push(effect) })
  return BirthdayFormPage()
}

function renderExistingBirthdayForm() {
  return renderForm(['', '', '', 'pending', false, '', 'solar', '2000-01-01', false, true, false, false, false])
}

async function flushPageActions() {
  await new Promise(resolve => setTimeout(resolve, 0))
}

beforeEach(() => {
  jest.clearAllMocks()
  hookValues = []
  effects = []
  ;(Taro.showModal as jest.Mock).mockImplementation(() => {})
  ;(Taro.showToast as jest.Mock).mockImplementation(() => {})
  ;(Taro.reLaunch as jest.Mock).mockImplementation(() => {})
  ;(callApi as jest.Mock).mockResolvedValue({ ok: true })
})

test('编辑已有生日时显示单独的删除入口', () => {
  const tree = renderExistingBirthdayForm()
  expect(findByClass(tree, 'form-delete')?.props.onClick).toEqual(expect.any(Function))
})

test('删除入口要求确认；确认后删除并返回月历', async () => {
  jest.useFakeTimers()
  const tree = renderExistingBirthdayForm()
  const button = findByClass(tree, 'form-delete')
  button.props.onClick()
  const options = (Taro.showModal as jest.Mock).mock.calls[0][0]
  expect(options.title).toBe('删除我的生日')
  expect(options.content).toContain('无法撤销')

  await options.success({ confirm: true })
  jest.advanceTimersByTime(800)
  expect(callApi).toHaveBeenCalledWith('deleteBirthday')
  expect(Taro.reLaunch).toHaveBeenCalledWith({ url: '/pages/calendar/index' })
  jest.useRealTimers()
})

test('取消生日删除不会调用云函数', async () => {
  const tree = renderExistingBirthdayForm()
  findByClass(tree, 'form-delete').props.onClick()
  const options = (Taro.showModal as jest.Mock).mock.calls[0][0]

  await options.success({ confirm: false, cancel: true })
  expect(callApi).not.toHaveBeenCalledWith('deleteBirthday')
  expect(Taro.reLaunch).not.toHaveBeenCalled()
})

test('生日资料读取失败时阻止保存覆盖，并允许重新加载后继续', async () => {
  ;(callApi as jest.Mock)
    .mockRejectedValueOnce(new Error('network timeout'))
    .mockResolvedValueOnce(null)

  renderForm()
  effects.forEach(effect => effect())
  await flushPageActions()

  let tree = renderForm()
  expect(findByClass(tree, 'form-load-error')).not.toBeNull()
  expect(findByClass(tree, 'form-save')).toBeNull()
  expect(callApi).not.toHaveBeenCalledWith('submitBirthday', expect.anything())

  findByClass(tree, 'form-load-retry').props.onClick()
  await flushPageActions()
  tree = renderForm()

  expect(callApi).toHaveBeenCalledTimes(2)
  expect(findByClass(tree, 'form-load-error')).toBeNull()
  expect(findByClass(tree, 'form-save')).not.toBeNull()
})

test('新用户手动填写后保存正确的生日字段并返回月历', async () => {
  ;(callApi as jest.Mock).mockImplementation(async action => action === 'getMyBirthday' ? null : { ok: true })
  renderForm()
  effects.forEach(effect => effect())
  await flushPageActions()

  const readyTree = renderForm()
  findByClass(readyTree, 'form-input').props.onInput({ detail: { value: '小林' } })
  const completedTree = renderForm()
  jest.useFakeTimers()
  findByClass(completedTree, 'form-save').props.onClick()
  await Promise.resolve()
  await Promise.resolve()

  expect(callApi).toHaveBeenCalledWith('submitBirthday', {
    displayName: '小林', avatar: '', celebrate: 'solar', birthDate: '2000-01-01',
  })
  expect(Taro.showToast).toHaveBeenCalledWith({ title: '已保存', icon: 'success' })
  jest.advanceTimersByTime(800)
  expect(Taro.reLaunch).toHaveBeenCalledWith({ url: '/pages/calendar/index' })
  jest.useRealTimers()
})

test('用户主动选头像后上传云文件，昵称仍由昵称输入框单独提供', async () => {
  ;(callApi as jest.Mock).mockResolvedValue(null)
  ;(Taro.cloud.uploadFile as jest.Mock).mockResolvedValue({ fileID: 'cloud://avatars/user.png' })
  renderForm()
  effects.forEach(effect => effect())
  await flushPageActions()

  const initialTree = renderForm()
  const chooseAvatar = findByClass(initialTree, 'profile-consent-btn')
  expect(chooseAvatar.props.openType).toBe('chooseAvatar')
  expect(chooseAvatar.props.children).toBe('选择微信头像')
  expect(chooseAvatar.props.onClick).toBeUndefined()
  await chooseAvatar.props.onChooseAvatar({ detail: { avatarUrl: '/tmp/avatar.png' } })

  const tree = renderForm()
  expect(Taro.cloud.uploadFile).toHaveBeenCalledWith(expect.objectContaining({
    cloudPath: expect.stringMatching(/^avatars\/.+\.png$/),
    filePath: '/tmp/avatar.png',
  }))
  expect(findByClass(tree, 'profile-consent-status')).not.toBeNull()
  expect(findByClass(tree, 'form-input').props.type).toBe('nickname')
})

test('微信头像能力失败时给出明确提示，并保留手动填写入口', async () => {
  ;(callApi as jest.Mock).mockResolvedValue(null)
  renderForm()
  effects.forEach(effect => effect())
  await flushPageActions()

  const button = findByClass(renderForm(), 'profile-consent-btn')
  expect(button.props.onError).toEqual(expect.any(Function))
  button.props.onError({ detail: { errMsg: 'chooseAvatar:fail unsupported' } })
  expect(hookValues[5]).toContain('当前微信版本暂不支持头像选择')
  expect(Taro.showToast).toHaveBeenCalledWith({ title: '头像选择未完成，可直接填写名字', icon: 'none' })
})

test('选择自己填写时不触发微信头像授权或上传，名字输入仍可用', async () => {
  ;(callApi as jest.Mock).mockResolvedValue(null)
  renderForm()
  effects.forEach(effect => effect())
  await flushPageActions()

  const tree = renderForm()
  const actions = findByClass(tree, 'profile-consent-actions').props.children
  actions[1].props.onClick()
  const manualTree = renderForm()

  expect(hookValues[3]).toBe('manual')
  expect(Taro.cloud.uploadFile).not.toHaveBeenCalled()
  expect(findByClass(manualTree, 'profile-consent-status')).not.toBeNull()
  expect(findByClass(manualTree, 'form-input').props.type).toBe('nickname')
})

test('微信头像上传失败时清除未上传头像并回退到手动填写', async () => {
  ;(callApi as jest.Mock).mockResolvedValue(null)
  ;(Taro.cloud.uploadFile as jest.Mock).mockRejectedValue(new Error('storage unavailable'))
  renderForm()
  effects.forEach(effect => effect())
  await flushPageActions()

  const tree = renderForm()
  await findByClass(tree, 'profile-consent-btn').props.onChooseAvatar({ detail: { avatarUrl: '/tmp/avatar.png' } })
  const fallbackTree = renderForm()

  expect(hookValues[1]).toBe('')
  expect(hookValues[2]).toBe('')
  expect(hookValues[3]).toBe('manual')
  expect(Taro.showToast).toHaveBeenCalledWith({ title: 'storage unavailable', icon: 'none' })
  expect(findByClass(fallbackTree, 'profile-consent-status')).not.toBeNull()
})
