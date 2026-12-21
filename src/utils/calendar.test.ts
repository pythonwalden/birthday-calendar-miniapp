import { buildMonthGrid, getSelectedDayMarks } from './calendar'

test('2026-09：5 行 35 格，周一 08-31 起，10-04 止（不保留纯下月凑数行）', () => {
  const cells = buildMonthGrid(2026, 9)
  expect(cells.length).toBe(35)
  expect(cells[0]).toMatchObject({ date: '2026-08-31', day: 31, inMonth: false })
  expect(cells[1]).toMatchObject({ date: '2026-09-01', day: 1, inMonth: true })
  expect(cells[34]).toMatchObject({ date: '2026-10-04', inMonth: false })
})

test('2026-04：首行含 3 月尾、5 行收尾（2026-04-05 有生日标记）', () => {
  const cells = buildMonthGrid(2026, 4)
  expect(cells.length).toBe(35)
  expect(cells[0]).toMatchObject({ date: '2026-03-30', inMonth: false })
  expect(cells[4]).toMatchObject({ date: '2026-04-03' })
})

test('选中日期详情只取该日期的寿星，不混入没有具体日期的 skipped 项', () => {
  const marks = {
    '2026-04-01': [{ displayName: '小明', avatar: '', label: '阳历4月1日' }]
  }
  expect(getSelectedDayMarks(marks, '2026-04-01')).toEqual(marks['2026-04-01'])
  expect(getSelectedDayMarks(marks, '2026-04-02')).toEqual([])
})
