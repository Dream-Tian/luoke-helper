// 远行商人记录页的日历筛选：按北京时间生成月份格子，只做纯计算。

const HOUR = 60 * 60 * 1000;
const SHANGHAI_OFFSET = 8 * HOUR;

export const CALENDAR_WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** 毫秒时间戳 → 北京时间 YYYY-MM-DD。 */
export function beijingDayKey(ms: number): string {
  const date = new Date(ms + SHANGHAI_OFFSET);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** 'YYYY-MM' → 'YYYY年M月'。 */
export function monthLabel(month: string): string {
  const [year, value] = month.split('-').map(Number);
  return `${year}年${value}月`;
}

/** 月份前后平移，自动跨年。 */
export function shiftMonth(month: string, delta: number): string {
  const [year, value] = month.split('-').map(Number);
  const total = year * 12 + (value - 1) + delta;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

export type CalendarCell = { key: string | null; day: number | null };

/** 生成该月的周一起始网格；前后补空格让 7 列对齐。 */
export function buildMonthGrid(month: string): CalendarCell[] {
  const [year, value] = month.split('-').map(Number);
  const firstWeekday = new Date(Date.UTC(year, value - 1, 1)).getUTCDay();
  const leading = (firstWeekday + 6) % 7;
  const days = new Date(Date.UTC(year, value, 0)).getUTCDate();
  const cells: CalendarCell[] = [];
  for (let index = 0; index < leading; index += 1) cells.push({ key: null, day: null });
  for (let day = 1; day <= days; day += 1) {
    cells.push({ key: `${month}-${pad(day)}`, day });
  }
  while (cells.length % 7 !== 0) cells.push({ key: null, day: null });
  return cells;
}