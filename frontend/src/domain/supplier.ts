import type { EntryRow } from '@/data/types'

export const MODULE = 'supplier'
export const ENTITY = '供苗记录'
export const NAME = '供苗记录'
export const OPERATION_TERM = "确认供苗"
export const FIELDS = ["供应商名称", "供苗批次", "供苗数量", "到货日期", "登记编号", "负责人", "附注"]
export const REQUIRED_FIELDS = ["供应商名称", "供苗批次", "供苗数量"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"确认供苗": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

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
