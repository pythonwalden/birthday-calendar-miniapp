import { BirthdayRecord } from '../services/api'

export interface FriendThisYearBirthday {
  date: string | null
  label: string
  skipped: boolean
}

export function formatBirthday(record: BirthdayRecord): string {
  if (record.type === 'solar') {
    return record.solarDate ? `阳历 ${record.solarDate}` : '阳历日期未填写'
  }

  if (!record.lunar) return '农历日期未填写'

  return `农历 ${record.lunar.month}月${record.lunar.day}日${record.lunar.isLeap ? '（闰月）' : ''}`
}

export function formatFriendBirthday(value: FriendThisYearBirthday): string {
  if (value.date) {
    const [, month, day] = value.date.split('-')
    return `${parseInt(month, 10)}月${parseInt(day, 10)}日 · ${value.label}`
  }

  if (value.skipped) return value.label || '今年不过生日'
  return '还没填写生日'
}
