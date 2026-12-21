export interface Cell { key: string; day: number; date: string; inMonth: boolean }

export function getSelectedDayMarks<T>(marks: Record<string, T[]>, selected: string): T[] {
  return selected ? marks[selected] || [] : []
}

/** 月历网格：整周行、只保留覆盖当月的行（去掉纯下月凑数行），周一起始 */
export function buildMonthGrid(year: number, month: number): Cell[] {
  const first = new Date(year, month - 1, 1)
  const offset = (first.getDay() + 6) % 7 // 周一=0
  const daysInMonth = new Date(year, month, 0).getDate()
  const rows = Math.ceil((offset + daysInMonth) / 7)
  const start = new Date(year, month - 1, 1 - offset)
  const cells: Cell[] = []
  for (let i = 0; i < rows * 7; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    cells.push({ key: date, day: d.getDate(), date, inMonth: d.getMonth() === month - 1 })
  }
  return cells
}
