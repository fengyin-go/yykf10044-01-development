import type { HandoverState } from './types'

/**
 * 场景锚定日期：A7 本轮巡测发生在 2026-12-02。
 * E1 已于 08:10 测得 21 厘米；E2 未到；E3 到场但因积水未测。
 * 这是「旧图」首次打开时的播种状态，重置后也回到这里。
 */
export const ROUND_DATE = '2026-12-02'
export const DATE_COMPACT = ROUND_DATE.replace(/-/g, '')

export const MAP_VIEW_WIDTH = 400
export const MAP_VIEW_HEIGHT = 460

export function buildSeedState(): HandoverState {
  return {
    schema: 1,
    round: {
      id: `R-A7-${DATE_COMPACT}`,
      plotCode: 'A7',
      date: ROUND_DATE,
      title: `A7 样地 · ${ROUND_DATE} 本轮巡测`,
      previousShift: '早班',
      successor: '接班（午班）',
    },
    plot: {
      code: 'A7',
      name: 'A7 号样地',
      areaMu: '12.6 亩',
      viewWidth: MAP_VIEW_WIDTH,
      viewHeight: MAP_VIEW_HEIGHT,
    },
    points: [
      {
        code: 'E1',
        name: 'E1 巡测点',
        x: 112,
        y: 148,
        routeOrder: 1,
        seedStatus: 'measured',
        reason: '早班已完成测量',
        desc: '样地西北侧第一样点，靠近入地口。',
      },
      {
        code: 'E2',
        name: 'E2 巡测点',
        x: 228,
        y: 232,
        routeOrder: 2,
        seedStatus: 'not_arrived',
        reason: '上一班巡测路线在 E1 后中断，尚未到达 E2',
        desc: '样地中部样点，沿巡测步道第二个点位。',
      },
      {
        code: 'E3',
        name: 'E3 巡测点',
        x: 288,
        y: 318,
        routeOrder: 3,
        seedStatus: 'arrived_blocked',
        reason: '到场后发现点位积水，无法下尺测量',
        nearWater: true,
        desc: '样地东南侧低洼样点，雨后易积水。',
      },
    ],
    reports: [
      {
        id: 'report-e1-seed',
        no: 'HB-E1-001',
        kind: 'shift',
        roundId: `R-A7-${DATE_COMPACT}`,
        plotCode: 'A7',
        pointCode: 'E1',
        valueCm: 21,
        measuredAt: `${ROUND_DATE}T08:10`,
        handler: '前班·陈耘',
        status: 'adopted',
        originChannel: 'seed',
        channels: ['seed'],
        note: '早班巡测原读数，交班时已采纳，不可修改',
        createdAt: `${ROUND_DATE}T08:12`,
        adoptedAt: `${ROUND_DATE}T08:12`,
        immutable: true,
      },
    ],
    credentials: [],
    localObservations: [],
    dispatches: [
      {
        id: `PW-A7-E1`,
        roundId: `R-A7-${DATE_COMPACT}`,
        plotCode: 'A7',
        pointCode: 'E1',
        title: 'E1 巡测派工',
        reason: '按本轮路线测量 E1',
        status: 'done',
        assignee: '前班·陈耘',
        createdAt: `${ROUND_DATE}T07:40`,
        closedAt: `${ROUND_DATE}T08:12`,
        closeNote: '08:10 测得 21 厘米并采纳，本轮办结',
      },
      {
        id: `PW-A7-E2`,
        roundId: `R-A7-${DATE_COMPACT}`,
        plotCode: 'A7',
        pointCode: 'E2',
        title: 'E2 补测派工',
        reason: '未到达：上一班未走到 E2，需要接班人补测',
        status: 'open',
        createdAt: `${ROUND_DATE}T08:20`,
      },
      {
        id: `PW-A7-E3`,
        roundId: `R-A7-${DATE_COMPACT}`,
        plotCode: 'A7',
        pointCode: 'E3',
        title: 'E3 积水补测派工',
        reason: '到场未测：E3 点位积水，需要退水后补测',
        status: 'open',
        createdAt: `${ROUND_DATE}T08:20`,
      },
    ],
    sequence: {
      report: 1,
      credentialSeq: {},
    },
    updatedAt: new Date().toISOString(),
  }
}
