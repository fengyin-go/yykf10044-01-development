/**
 * 田间交班 · 样地巡测分布图（接班视图）领域模型。
 *
 * 一条核心纪律：实测回报（Report）与本轮采纳读数（adopted Report）分开办理。
 * 补测凭据（Credential）是同一次现场实测的唯一核对键，两个页面提交同一次
 * 实测时按补测号去重，只接纳一份原回报；已采纳的本轮读数不会被迟到回报覆盖，
 * 也不会因此重开派工。
 */

/** 地图点位的三种巡测状态：已测 / 未到 / 到场未测。 */
export type PointDisplayStatus = 'measured' | 'not_arrived' | 'arrived_blocked'

export interface SurveyPoint {
  /** 点位编号，如 E1 / E2 / E3 */
  code: string
  /** 点位名称 */
  name: string
  /** 地图 SVG 坐标系中的横坐标（viewBox 宽 400） */
  x: number
  /** 地图 SVG 坐标系中的纵坐标（viewBox 高 460） */
  y: number
  /** 巡测路线顺序 */
  routeOrder: number
  /** 首轮播种时的状态 */
  seedStatus: PointDisplayStatus
  /** 未到 / 积水等现场原因 */
  reason?: string
  /** 是否紧邻积水区 */
  nearWater?: boolean
  /** 点位说明 */
  desc?: string
}

export interface SurveyPlot {
  /** 样地编号，如 A7 */
  code: string
  name: string
  areaMu: string
  /** 地图 viewBox 尺寸，点位坐标按此换算百分比定位 */
  viewWidth: number
  viewHeight: number
}

export interface RoundInfo {
  /** 本轮巡测编号 */
  id: string
  plotCode: string
  /** 锚定日期 YYYY-MM-DD */
  date: string
  title: string
  previousShift: string
  successor: string
}

/** 回报来源类别：前班补录 / 接班人持凭据现场回报 */
export type ReportKind = 'shift' | 'field'

/**
 * pending 待核（实测回报已写入交班待办，尚未办理采纳）
 * adopted 已采纳（本轮唯一生效读数）
 * archived 已核对留存（迟到回报等，不覆盖生效读数）
 * rejected 退回补正
 */
export type ReportStatus = 'pending' | 'adopted' | 'archived' | 'rejected'

/** 提交页面：接班图 / 生长记录 / 基线播种 */
export type SubmitChannel = 'map' | 'growth' | 'seed'

export interface FieldReport {
  id: string
  /** 回报编号，如 HB-E2-001 */
  no: string
  kind: ReportKind
  roundId: string
  plotCode: string
  pointCode: string
  /** 现场回报绑定的原补测号（同一次实测的去重键） */
  credentialNo?: string
  /** 原始读数（厘米） */
  valueCm: number
  /** 实测时间（datetime-local 或 YYYY-MM-DD HH:mm） */
  measuredAt: string
  /** 原经手人 */
  handler: string
  status: ReportStatus
  /** 首次提交页面 */
  originChannel: SubmitChannel
  /** 同一份回报被哪些页面提交过（去重后合并） */
  channels: SubmitChannel[]
  /** 与通用生长记录行的联动来源，如 growth-row-4 */
  sourceRef?: string
  note?: string
  createdAt: string
  adoptedAt?: string
  archivedAt?: string
  reviewNote?: string
  /** 基线原读数（E1）不可修改 */
  immutable?: boolean
}

export interface Credential {
  /** 补测凭据号 / 原补测号，如 BC-A7-E2-20261202-01 */
  no: string
  roundId: string
  plotCode: string
  pointCode: string
  /** 凭据持有人（接班人 / 原经手人） */
  holder: string
  issuedAt: string
  seq: number
}

/** 无信号时保存在本机的观察记录，凭补测号稍后交回 */
export interface LocalObservation {
  credentialNo: string
  roundId: string
  plotCode: string
  pointCode: string
  valueCm: number
  measuredAt: string
  handler: string
  savedAt: string
  updatedAt: string
  /** 交回后关联的正式回报 id */
  reportId?: string
}

/** 派工任务：班组按本轮点位派工，本轮办结后停止派该点 */
export type DispatchStatus = 'open' | 'claimed' | 'done'
export interface DispatchTask {
  id: string
  roundId: string
  plotCode: string
  pointCode: string
  title: string
  reason: string
  status: DispatchStatus
  assignee?: string
  credentialNo?: string
  createdAt: string
  closedAt?: string
  closeNote?: string
}

export interface HandoverState {
  schema: 1
  round: RoundInfo
  plot: SurveyPlot
  points: SurveyPoint[]
  reports: FieldReport[]
  credentials: Credential[]
  localObservations: LocalObservation[]
  dispatches: DispatchTask[]
  sequence: {
    report: number
    credentialSeq: Record<string, number>
  }
  updatedAt: string
}

export interface ActionOutcome<T = unknown> {
  ok: boolean
  message: string
  /** 命中幂等去重：返回的是已接纳的同一份回报 */
  duplicate?: boolean
  /** 重复领取凭据等幂等命中 */
  already?: boolean
  data?: T
}

export interface FieldReportInput {
  credentialNo: string
  valueCm: number | string
  measuredAt: string
  handler?: string
  channel: SubmitChannel
}

export interface ShiftReportInput {
  pointCode: string
  valueCm: number | string
  measuredAt: string
  handler?: string
  note?: string
}

export interface LocalObservationInput {
  credentialNo: string
  valueCm: number | string
  measuredAt: string
  handler?: string
}
