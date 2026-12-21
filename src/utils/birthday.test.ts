import { BirthdayRecord } from '../services/api'
import { formatBirthday, formatFriendBirthday } from './birthday'

test('阳历生日格式化', () => {
  const record: BirthdayRecord = {
    displayName: '小明',
    type: 'solar',
    solarDate: '2000-01-01',
    lunar: null
  }
  expect(formatBirthday(record)).toBe('阳历 2000-01-01')
})

test('农历数据缺失时不抛异常', () => {
  const record: BirthdayRecord = {
    displayName: '小明',
    type: 'lunar',
    solarDate: null,
    lunar: null
  }
  expect(formatBirthday(record)).toBe('农历日期未填写')
})

test('农历生日格式化', () => {
  const record: BirthdayRecord = {
    displayName: '小明',
    type: 'lunar',
    solarDate: null,
    lunar: { year: 2000, month: 1, day: 2, isLeap: true, leapPreference: 'ordinary' }
  }
  expect(formatBirthday(record)).toBe('农历 1月2日（闰月）')
})

test('好友今年生日格式化：有日期时显示日期和标签', () => {
  expect(formatFriendBirthday({ date: '2026-09-25', label: '农历8月15日', skipped: false }))
    .toBe('9月25日 · 农历8月15日')
})

test('好友闰月生日今年不过时不显示成未填写', () => {
  expect(formatFriendBirthday({ date: null, label: '闰月生日，今年不过', skipped: true }))
    .toBe('闰月生日，今年不过')
})

test('好友没有生日记录时显示未填写', () => {
  expect(formatFriendBirthday({ date: null, label: '', skipped: false })).toBe('还没填写生日')
})
