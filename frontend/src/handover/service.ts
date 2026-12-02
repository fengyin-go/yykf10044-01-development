import type { EntryRow } from '@/data/types'

import { DATE_COMPACT, ROUND_DATE } from './seed'
import {
  handoverState,
  readPersistedState,
  resetHandoverState,
  syncReactiveState,
  writePersistedState,
} from './store'
import { nowInput } from './format'
import type {
  ActionOutcome,
  FieldReport,
  FieldReportInput,
  HandoverState,
  LocalObservationInput,
  ShiftReportInput,
  SubmitChannel,
} from './types'

/* ------------------------------------------------------------------ */
/* 读取 / 选择器                                                        */
/* ------------------------------------------------------------------ */

export function state(): HandoverState {
  return handoverState
}

export function currentRound(s: HandoverState = handoverState) {
  return s.round
}

export function findPoint(code: string, s: HandoverState = handoverState) {
  const normalized = code.trim().toUpperCase()
  return s.points.find((p) => p.code.toUpperCase() === normalized)
}

export function findCredential(no: string, s: HandoverState = handoverState) {
  const normalized = no.trim().toUpperCase()
  return s.credentials.find((c) => c.no.toUpperCase() === normalized)
}

/** 本轮该点位已采纳的唯一生效读数。 */
export function effectiveReport(pointCode: string, s: HandoverState = handoverState): FieldReport | undefined {
  return s.reports.find(
    (r) => r.roundId === s.round.id && r.pointCode.toUpperCase() === pointCode.toUpperCase() && r.status === 'adopted',
  )
}

export function credentialForPoint(pointCode: string, s: HandoverState = handoverState) {
  return s.credentials
    .filter((c) => c.pointCode.toUpperCase() === pointCode.toUpperCase())
    .sort((a, b) => b.seq - a.seq)[0]
}

export function localObservationFor(credentialNo: string, s: HandoverState = handoverState) {
  const normalized = credentialNo.trim().toUpperCase()
  return s.localObservations.find((o) => o.credentialNo.toUpperCase() === normalized)
}

export function dispatchForPoint(pointCode: string, s: HandoverState = handoverState) {
  return s.dispatches.find((d) => d.pointCode.toUpperCase() === pointCode.toUpperCase())
}

/** 地图点位的展示状态：有生效读数即已测，否则按播种原因区分未到 / 到场未测。 */
export function displayStatusOf(
  pointCode: string,
  s: HandoverState = handoverState,
): 'measured' | 'not_arrived' | 'arrived_blocked' {
  if (effectiveReport(pointCode, s)) return 'measured'
  const point = findPoint(pointCode, s)
  return point?.seedStatus ?? 'not_arrived'
}

export interface TodoGroups {
  adopted: FieldReport[]
  pending: FieldReport[]
  archived: FieldReport[]
}

export function todoGroups(s: HandoverState = handoverState): TodoGroups {
  const byTime = (a: FieldReport, b: FieldReport) =>
    (b.adoptedAt ?? b.createdAt).localeCompare(a.adoptedAt ?? a.createdAt)
  return {
    adopted: s.reports.filter((r) => r.status === 'adopted').sort(byTime),
    pending: s.reports.filter((r) => r.status === 'pending').sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    archived: s.reports
      .filter((r) => r.status === 'archived' || r.status === 'rejected')
      .sort((a, b) => b.archivedAt?.localeCompare(a.archivedAt ?? '') ?? 0),
  }
}

export function coverageCounts(s: HandoverState = handoverState) {
  return {
    measured: s.points.filter((p) => displayStatusOf(p.code, s) === 'measured').length,
    notArrived: s.points.filter((p) => displayStatusOf(p.code, s) === 'not_arrived').length,
    arrivedBlocked: s.points.filter((p) => displayStatusOf(p.code, s) === 'arrived_blocked').length,
    total: s.points.length,
  }
}

/* ------------------------------------------------------------------ */
/* 统一的「读最新存储 -> 改 -> 落盘 -> 同步响应式」入口，保证跨页面/跨标签 */
/* 页并发提交时按补测号去重仍然成立。                                      */
/* ------------------------------------------------------------------ */

function applyMutation(mutator: (draft: HandoverState) => ActionOutcome): ActionOutcome {
  const latest = readPersistedState()
  const outcome = mutator(latest)
  if (outcome.ok) {
    writePersistedState(latest)
    syncReactiveState(latest)
  } else {
    // 校验失败时也把响应式单例对齐到持久化现状，避免界面停留在旧内存态。
    syncReactiveState(latest)
  }
  return outcome
}

function parseCm(value: number | string): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null
  const matched = String(value).trim().match(/-?\d+(?:\.\d+)?/)
  if (!matched) return null
  const num = Number(matched[0])
  return Number.isFinite(num) && num > 0 ? num : null
}

function requireText(value: string | undefined, label: string): string | null {
  if (!value || !value.trim()) return `请填写${label}`
  return null
}

/* ------------------------------------------------------------------ */
/* 1) 从旧图领取点位补测凭据                                            */
/* ------------------------------------------------------------------ */

export function claimCredential(input: { pointCode: string; handler?: string }): ActionOutcome {
  return applyMutation((s) => {
    const point = findPoint(input.pointCode, s)
    if (!point) return { ok: false, message: `本轮没有 ${input.pointCode} 这个巡测点位` }

    const adopted = effectiveReport(point.code, s)
    if (adopted) {
      return {
        ok: false,
        message: `${point.code} 本轮已采纳 ${adopted.valueCm} 厘米（${formatBrief(adopted.measuredAt)}），无需再领取补测凭据`,
      }
    }

    const existing = credentialForPoint(point.code, s)
    if (existing) {
      // 重复点击 / 两个页面同时领取：幂等返回原凭据，不重复派工。
      return {
        ok: true,
        already: true,
        message: `${point.code} 已领取过补测凭据 ${existing.no}（经手人 ${existing.holder}），请使用原凭据登记`,
        data: { credentialNo: existing.no },
      }
    }

    const handler = input.handler?.trim() || s.round.successor || '接班人'
    const seq = (s.sequence.credentialSeq[point.code] ?? s.credentials.filter((c) => c.pointCode === point.code).length) + 1
    s.sequence.credentialSeq[point.code] = seq
    const no = `BC-${s.plot.code}-${point.code}-${DATE_COMPACT}-${String(seq).padStart(2, '0')}`
    const credential = {
      no,
      roundId: s.round.id,
      plotCode: s.plot.code,
      pointCode: point.code,
      holder: handler,
      issuedAt: nowInput(),
      seq,
    }
    s.credentials.push(credential)

    // 派工任务：同一玉石点本轮只有一张派工；领取即把 open 派工交给接班人。
    let dispatch = dispatchForPoint(point.code, s)
    if (!dispatch) {
      dispatch = {
        id: `PW-${s.plot.code}-${point.code}`,
        roundId: s.round.id,
        plotCode: s.plot.code,
        pointCode: point.code,
        title: `${point.code} 补测派工`,
        reason: point.reason ?? '接班补测',
        status: 'open',
        createdAt: nowInput(),
      }
      s.dispatches.push(dispatch)
    }
    if (dispatch.status === 'open') {
      dispatch.status = 'claimed'
      dispatch.assignee = handler
      dispatch.credentialNo = no
    }

    return {
      ok: true,
      message: `已领取 ${point.code} 补测凭据 ${no}，经手人登记为「${handler}」。到场后可在无信号时先保存本机观察，再凭原补测号交回。`,
      data: { credentialNo: no },
    }
  })
}

/* ------------------------------------------------------------------ */
/* 2) 无信号现场保存本机观察（不生成正式回报、不改本轮读数/派工）         */
/* ------------------------------------------------------------------ */

export function saveLocalObservation(input: LocalObservationInput): ActionOutcome {
  return applyMutation((s) => {
    const credential = findCredential(input.credentialNo, s)
    if (!credential) return { ok: false, message: `补测号 ${input.credentialNo} 不存在，请先从接班图领取凭据` }

    const cm = parseCm(input.valueCm)
    if (cm === null) return { ok: false, message: '请填写有效的实测读数（厘米，正数）' }
    const timeError = requireText(input.measuredAt, '实测时间')
    if (timeError) return { ok: false, message: timeError }
    const handler = input.handler?.trim() || credential.holder

    const now = nowInput()
    const existing = s.localObservations.find((o) => o.credentialNo.toUpperCase() === credential.no.toUpperCase())
    if (existing) {
      existing.valueCm = cm
      existing.measuredAt = input.measuredAt.trim()
      existing.handler = handler
      existing.updatedAt = now
      // 已交回的草稿再次保存不解除关联；交回去重由 submit 按补测号处理。
    } else {
      s.localObservations.push({
        credentialNo: credential.no,
        roundId: s.round.id,
        plotCode: s.plot.code,
        pointCode: credential.pointCode,
        valueCm: cm,
        measuredAt: input.measuredAt.trim(),
        handler,
        savedAt: now,
        updatedAt: now,
      })
    }

    return {
      ok: true,
      message: `已保存本机观察：${credential.pointCode} 实测 ${cm} 厘米、实测时间 ${formatBrief(input.measuredAt)}、经手人 ${handler}。已记住原补测号 ${credential.no}，回到有信号页面可凭它交回，不必重跑整块地。`,
      data: { credentialNo: credential.no },
    }
  })
}

/* ------------------------------------------------------------------ */
/* 3) 交回现场实测回报：接班图 / 生长记录两个页面共用，按原补测号去重     */
/* ------------------------------------------------------------------ */

export function submitFieldReport(input: FieldReportInput): ActionOutcome {
  return applyMutation((s) => {
    const credential = findCredential(input.credentialNo, s)
    if (!credential) return { ok: false, message: `补测号 ${input.credentialNo} 不存在，无法交回现场回报` }

    const cm = parseCm(input.valueCm)
    if (cm === null) return { ok: false, message: '请填写有效的实测读数（厘米，正数）' }
    const timeError = requireText(input.measuredAt, '实测时间')
    if (timeError) return { ok: false, message: timeError }
    const handler = input.handler?.trim() || credential.holder

    // 同一补测号的现场回报只接纳一份原回报：两个页面同时/先后提交都合并到它。
    const original = s.reports.find((r) => r.kind === 'field' && r.credentialNo?.toUpperCase() === credential.no.toUpperCase())
    if (original) {
      if (!original.channels.includes(input.channel)) original.channels.push(input.channel)
      const draft = s.localObservations.find((o) => o.credentialNo.toUpperCase() === credential.no.toUpperCase())
      if (draft && !draft.reportId) draft.reportId = original.id
      return {
        ok: true,
        duplicate: true,
        message: `按原补测号 ${credential.no} 核对：${credential.pointCode} 的同一次 ${original.valueCm} 厘米现场回报只有一份（${original.no}），本次从${channelName(input.channel)}提交已合并为同一回报，不重复接纳。`,
        data: { reportId: original.id, duplicate: true },
      }
    }

    s.sequence.report += 1
    const id = `r-${s.sequence.report}`
    const report: FieldReport = {
      id,
      no: `HB-${credential.pointCode}-${String(s.sequence.report).padStart(3, '0')}`,
      kind: 'field',
      roundId: s.round.id,
      plotCode: s.plot.code,
      pointCode: credential.pointCode,
      credentialNo: credential.no,
      valueCm: cm,
      measuredAt: input.measuredAt.trim(),
      handler,
      status: 'pending',
      originChannel: input.channel,
      channels: [input.channel],
      note: '接班人持补测凭据到场实测的现场回报',
      createdAt: nowInput(),
    }
    s.reports.push(report)

    const draft = s.localObservations.find((o) => o.credentialNo.toUpperCase() === credential.no.toUpperCase())
    if (draft) draft.reportId = id

    // 关键不变量：迟到回报只进待核，绝不自动覆盖本轮已采纳读数，也不创建新派工。
    const adopted = effectiveReport(credential.pointCode, s)
    const suffix = adopted
      ? `注意：${credential.pointCode} 本轮已采纳 ${adopted.valueCm} 厘米（${formatBrief(adopted.measuredAt)}）为唯一生效读数，本回报保留为待核现场记录，不覆盖、不重开派工。`
      : '回报已写入交班待办（待核），由班组核对后办理采纳。'

    return {
      ok: true,
      message: `接班现场回报已交回：${credential.pointCode} ${cm} 厘米 / ${formatBrief(input.measuredAt)} / 经手人 ${handler} / 补测号 ${credential.no}。${suffix}`,
      data: { reportId: id, duplicate: false },
    }
  })
}

/* ------------------------------------------------------------------ */
/* 4) 前班在生长记录页面补录本轮读数（登记 -> 待采纳；可一步登记并采纳）  */
/* ------------------------------------------------------------------ */

export function registerShiftReport(input: ShiftReportInput): ActionOutcome {
  return applyMutation((s) => {
    const point = findPoint(input.pointCode, s)
    if (!point) return { ok: false, message: `本轮没有 ${input.pointCode} 这个巡测点位` }
    const cm = parseCm(input.valueCm)
    if (cm === null) return { ok: false, message: '请填写有效的补录读数（厘米，正数）' }
    const measuredAt = input.measuredAt?.trim() || nowInput()
    const handler = input.handler?.trim() || '前班记录员'

    s.sequence.report += 1
    const id = `r-${s.sequence.report}`
    const report: FieldReport = {
      id,
      no: `HB-${point.code}-${String(s.sequence.report).padStart(3, '0')}`,
      kind: 'shift',
      roundId: s.round.id,
      plotCode: s.plot.code,
      pointCode: point.code,
      valueCm: cm,
      measuredAt,
      handler,
      status: 'pending',
      originChannel: 'growth',
      channels: ['growth'],
      note: input.note?.trim() || '前一班从生长记录页面补录的本轮读数',
      createdAt: nowInput(),
    }
    s.reports.push(report)
    return {
      ok: true,
      message: `前班补录已登记到交班待办：${point.code} ${cm} 厘米（${formatBrief(measuredAt)}，经手人 ${handler}），状态「待核」，可执行「采纳为本轮读数」。`,
      data: { reportId: id },
    }
  })
}

/** 登记后立即采纳（对应「登记并采纳 23 厘米」的一步式操作）。 */
export function registerAndAdoptShiftReport(input: ShiftReportInput): ActionOutcome {
  const registered = registerShiftReport(input)
  if (!registered.ok) return registered
  const reportId = (registered.data as { reportId?: string } | undefined)?.reportId
  if (typeof reportId !== 'string') return registered
  return adoptReport(reportId)
}

/* ------------------------------------------------------------------ */
/* 5) 办理交班待办：采纳 / 核对归档 / 退回                                */
/* ------------------------------------------------------------------ */

export function adoptReport(reportId: string): ActionOutcome {
  return applyMutation((s) => {
    const report = s.reports.find((r) => r.id === reportId)
    if (!report) return { ok: false, message: '没有找到这条交班回报' }
    if (report.status === 'adopted') {
      return { ok: true, already: true, message: `${report.pointCode} 的 ${report.valueCm} 厘米已在本轮采纳，无需重复办理` }
    }
    if (report.status === 'rejected') {
      return { ok: false, message: '该回报已退回补正，不能直接采纳' }
    }

    // 本轮同一点位只允许一个生效读数：先采纳的为准，后到的不能覆盖。
    const current = s.reports.find(
      (r) =>
        r.roundId === s.round.id &&
        r.pointCode === report.pointCode &&
        r.status === 'adopted' &&
        r.id !== report.id,
    )
    if (current) {
      return {
        ok: false,
        message: `${report.pointCode} 本轮唯一生效读数已是 ${current.valueCm} 厘米（${formatBrief(current.measuredAt)}，${current.no}）。${report.valueCm} 厘米这条回报不能覆盖它，也不会重开派工；请改为「核对归档」留存原始回报。`,
      }
    }

    report.status = 'adopted'
    report.adoptedAt = nowInput()

    // 班组办完本轮该点 -> 派工办结，停止再派这个点（迟到回报不会触发新人派工）。
    const dispatch = dispatchForPoint(report.pointCode, s)
    if (dispatch && dispatch.status !== 'done') {
      dispatch.status = 'done'
      dispatch.closedAt = nowInput()
      dispatch.closeNote = `本轮已采纳 ${report.valueCm} 厘米（${report.no}），巡测办结，停止派工`
    }

    return {
      ok: true,
      message: `已采纳 ${report.pointCode} ${report.valueCm} 厘米（实测 ${formatBrief(report.measuredAt)}，经手人 ${report.handler}）为本轮唯一生效读数；该点派工已办结，不再派出第三人。`,
    }
  })
}

export function archiveReport(reportId: string, reviewNote?: string): ActionOutcome {
  return applyMutation((s) => {
    const report = s.reports.find((r) => r.id === reportId)
    if (!report) return { ok: false, message: '没有找到这条交班回报' }
    if (report.status === 'archived') return { ok: true, already: true, message: '该回报已核对归档' }
    report.status = 'archived'
    report.archivedAt = nowInput()
    report.reviewNote = reviewNote?.trim() || '已与原凭据/原读数核对，作为现场原始记录留存，不改变本轮生效读数'
    return {
      ok: true,
      message: `已核对归档 ${report.pointCode} ${report.valueCm} 厘米回报（${report.no}）：原始读数与经手人保留可查，本轮生效读数与派工状态不变。`,
    }
  })
}

export function rejectReport(reportId: string, reason?: string): ActionOutcome {
  return applyMutation((s) => {
    const report = s.reports.find((r) => r.id === reportId)
    if (!report) return { ok: false, message: '没有找到这条交班回报' }
    report.status = 'rejected'
    report.archivedAt = nowInput()
    report.reviewNote = reason?.trim() || '核对未通过，退回补正'
    return { ok: true, message: `已退回 ${report.pointCode} 的 ${report.valueCm} 厘米回报，待补正后凭原补测号重新交回` }
  })
}

/* ------------------------------------------------------------------ */
/* 6) 与通用「生长记录」工作台联动：已确认且写明点位/读数的生长记录，       */
/*    作为前班补录回报纳入交班待办（幂等，按生长记录行 id 去重）。         */
/* ------------------------------------------------------------------ */

const POINT_TOKEN = /E\s*([1-9])\b/i
const CREDENTIAL_TOKEN = /BC-A7-E(\d{1,2})-\d{8}-\d{2}/i

export function syncGrowthRows(rows: EntryRow[]): ActionOutcome {
  return applyMutation((s) => {
    let created = 0
    for (const row of rows) {
      if (String(row.status) !== '已确认') continue
      const sourceRef = `growth-row-${row.id}`
      if (s.reports.some((r) => r.sourceRef === sourceRef)) continue

      const haystack = ['登记编号', '附注', '负责人', '记录日期', '冠幅变化']
        .map((field) => String(row[field] ?? ''))
        .join(' ')
      const credentialMatch = haystack.match(CREDENTIAL_TOKEN)
      const pointToken = credentialMatch ? `E${credentialMatch[1]}` : haystack.match(POINT_TOKEN)?.[0].replace(/\s/g, '').toUpperCase()
      const point = pointToken ? s.points.find((p) => p.code === pointToken.toUpperCase()) : undefined
      if (!point) continue

      const heightText = String(row['株高变化'] ?? '')
      const cmMatch = heightText.match(/-?\d+(?:\.\d+)?/)
      if (!cmMatch) continue
      const cm = Number(cmMatch[0])
      if (!Number.isFinite(cm) || cm <= 0) continue

      const dateText = String(row['记录日期'] ?? '').trim()
      const measuredAt = /^\d{4}-\d{2}-\d{2}$/.test(dateText) ? `${dateText}T09:00` : dateText || nowInput()

      // 同一期货位已有同值采纳读数时，视为同一次补录的联动，不再新增回报。
      const alreadyAdopted = s.reports.find(
        (r) => r.roundId === s.round.id && r.pointCode === point.code && r.status === 'adopted',
      )
      if (alreadyAdopted && Number(alreadyAdopted.valueCm) === cm) continue

      s.sequence.report += 1
      const id = `r-${s.sequence.report}`
      const canAdopt = !alreadyAdopted
      const report: FieldReport = {
        id,
        no: `HB-${point.code}-${String(s.sequence.report).padStart(3, '0')}`,
        kind: 'shift',
        roundId: s.round.id,
        plotCode: s.plot.code,
        pointCode: point.code,
        valueCm: cm,
        measuredAt,
        handler: String(row['负责人'] ?? '').trim() || '前班记录员',
        status: canAdopt ? 'adopted' : 'pending',
        originChannel: 'growth',
        channels: ['growth'],
        sourceRef,
        note: `由生长记录 #${row.id}「确认生长」联动${canAdopt ? '并采纳' : '，但该点位本轮已有采纳读数，留待核对'}`,
        createdAt: nowInput(),
        ...(canAdopt ? { adoptedAt: nowInput() } : {}),
      }
      s.reports.push(report)

      if (canAdopt) {
        const dispatch = dispatchForPoint(point.code, s)
        if (dispatch && dispatch.status !== 'done') {
          dispatch.status = 'done'
          dispatch.closedAt = nowInput()
          dispatch.closeNote = `生长记录联动采纳 ${cm} 厘米（${report.no}），巡测办结，停止派工`
        }
      }
      created += 1
    }
    return { ok: true, message: `生长记录联动核对完成，新增 ${created} 条补录回报`, data: { created } }
  })
}

/* ------------------------------------------------------------------ */
/* 重置                                                                */
/* ------------------------------------------------------------------ */

export function resetHandover(): ActionOutcome {
  resetHandoverState()
  return { ok: true, message: `已重置为 ${ROUND_DATE} A7 初始交班场景：E1 已测 21 厘米（08:10），E2 未到，E3 到场积水未测` }
}

function formatBrief(raw: string): string {
  return raw.replace('T', ' ').slice(0, 16)
}

function channelName(channel: SubmitChannel): string {
  return channel === 'map' ? '接班图' : channel === 'growth' ? '生长记录' : '基线页面'
}
