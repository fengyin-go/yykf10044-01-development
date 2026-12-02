/** 时间与展示格式化工具。 */

/** 生成 datetime-local 输入框所需的本地时间值 YYYY-MM-DDTHH:mm。 */
export function nowInput(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** 把 datetime-local / ISO / 空格分隔的时间统一成「YYYY-MM-DD HH:mm」展示。 */
export function formatTime(raw: string | undefined | null): string {
  if (!raw) return '—'
  const text = String(raw).trim()
  if (!text) return '—'
  // 2026-12-02T08:10 -> 2026-12-02 08:10
  const matched = text.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/)
  if (matched) return `${matched[1]} ${matched[2]}`
  // 只有日期
  const day = text.match(/^(\d{4}-\d{2}-\d{2})/)
  if (day) return day[1]
  return text
}

export function channelLabel(channel: string): string {
  switch (channel) {
    case 'map':
      return '接班图'
    case 'growth':
      return '生长记录'
    case 'seed':
      return '交班基线'
    default:
      return channel
  }
}

export function statusLabel(status: string): string {
  switch (status) {
    case 'pending':
      return '待核'
    case 'adopted':
      return '已采纳'
    case 'archived':
      return '已核对留存'
    case 'rejected':
      return '已退回'
    default:
      return status
  }
}
