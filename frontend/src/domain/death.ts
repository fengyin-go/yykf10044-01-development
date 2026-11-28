import type { EntryRow } from '@/data/types'

export const MODULE = 'death'
export const ENTITY = '死亡报告'
export const NAME = '死亡报告'
export const OPERATION_TERM = "确认报告"
export const FIELDS = ["死亡日期", "死亡原因", "处置方式", "补种计划", "登记编号", "负责人", "附注"]
export const REQUIRED_FIELDS = ["死亡日期", "死亡原因", "处置方式"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"确认报告": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

export function validate(values: Record<string, string>): string[] {
  return REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
}

export function actionTarget(action: string): string | undefined {
  return ACTION_RULES[action]
}

export function domainSnapshot(rows: EntryRow[]) {
  return {
    module: MODULE,
    entity: ENTITY,
    artifact: `${ENTITY}状态记录`,
    count: rows.length,
    abnormal: rows.filter((row) => row.abnormal).length,
    byStatus: Object.fromEntries(
      STATUS_ORDER.map((status) => [status, rows.filter((row) => row.status === status).length]),
    ),
  }
}
