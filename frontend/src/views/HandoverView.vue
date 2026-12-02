<template>
  <div class="ho-page" data-testid="handover-page">
    <header class="ho-hero">
      <div class="ho-eyebrow">田间交班 · 手机接班视图</div>
      <h2 class="ho-title">A7 样地巡测分布图</h2>
      <p class="ho-sub">
        {{ round.title }} · {{ round.previousShift }}交接给{{ round.successor }}
        <span class="ho-offline-tag">离线可存本机</span>
      </p>
    </header>

    <div class="ho-coverage" data-testid="coverage-summary">
      <button
        v-for="chip in coverageChips"
        :key="chip.key"
        type="button"
        class="ho-cov-chip"
        :class="[chip.cls, { active: mapFilter === chip.key }]"
        :data-testid="`coverage-chip-${chip.key}`"
        @click="toggleFilter(chip.key)"
      >
        <span class="ho-cov-num" :data-testid="`coverage-num-${chip.key}`">{{ chip.count }}</span>
        <span class="ho-cov-label">{{ chip.label }}</span>
      </button>
    </div>

    <section class="ho-panel ho-map-card" data-testid="map-card">
      <div
        class="map-canvas"
        data-testid="survey-map"
        :style="{ aspectRatio: `${plot.viewWidth} / ${plot.viewHeight}` }"
      >
        <svg class="map-svg" :viewBox="`0 0 ${plot.viewWidth} ${plot.viewHeight}`" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          <defs>
            <linearGradient id="ho-field-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="#e9f2e3" />
              <stop offset="1" stop-color="#d4e4cb" />
            </linearGradient>
            <radialGradient id="ho-water" cx="50%" cy="50%" r="55%">
              <stop offset="0" stop-color="#7dd3fc" stop-opacity="0.9" />
              <stop offset="1" stop-color="#38bdf8" stop-opacity="0.35" />
            </radialGradient>
            <marker id="ho-route-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="#5f8a72" />
            </marker>
          </defs>

          <rect x="0" y="0" :width="plot.viewWidth" :height="plot.viewHeight" rx="18" fill="#eef4ea" />
          <polygon points="36,70 352,48 372,392 52,414" fill="url(#ho-field-bg)" stroke="#8aa88f" stroke-width="2.5" />

          <!-- 作物行装饰 -->
          <g stroke="#b9cfb2" stroke-width="2" opacity="0.75">
            <line x1="38" y1="120" x2="356" y2="100" />
            <line x1="41" y1="180" x2="360" y2="158" />
            <line x1="44" y1="240" x2="363" y2="216" />
            <line x1="47" y1="300" x2="367" y2="274" />
            <line x1="49" y1="360" x2="370" y2="332" />
          </g>

          <!-- 入地口 -->
          <g>
            <rect x="46" y="104" width="30" height="17" rx="3" fill="#8a6d3b" />
            <text x="61" y="117" text-anchor="middle" font-size="11" fill="#fff" font-weight="700">入口</text>
          </g>

          <!-- 巡测路线：入口 -> E1 -> E2 -> E3 -->
          <polyline
            points="72,116 112,148 228,232 288,318"
            fill="none"
            stroke="#5f8a72"
            stroke-width="3"
            stroke-dasharray="8 7"
            stroke-linecap="round"
            marker-end="url(#ho-route-arrow)"
          />

          <!-- E3 旁积水区 -->
          <ellipse cx="322" cy="352" rx="48" ry="28" fill="url(#ho-water)" stroke="#0284c7" stroke-width="1.5" stroke-dasharray="4 3" />
          <text x="322" y="357" text-anchor="middle" font-size="13" fill="#075985" font-weight="700">积水区</text>
        </svg>

        <button
          v-for="marker in markers"
          :key="marker.code"
          type="button"
          class="map-marker"
          :class="[
            `marker-${marker.status}`,
            {
              selected: selectedCode === marker.code,
              dim: mapFilter !== 'all' && mapFilter !== marker.status,
              claimed: Boolean(marker.credential && !marker.effective),
            },
          ]"
          :style="{
            left: `${(marker.x / plot.viewWidth) * 100}%`,
            top: `${(marker.y / plot.viewHeight) * 100}%`,
          }"
          :data-testid="`map-point-${marker.code}`"
          :data-point="marker.code"
          :data-status="marker.status"
          :aria-label="`${marker.code} ${statusText(marker.status)}`"
          @click="selectPoint(marker.code)"
        >
          <span v-if="marker.credential && !marker.effective" class="mk-pulse" aria-hidden="true"></span>
          <span class="mk-pin">
            <span class="mk-code">{{ marker.code }}</span>
            <span v-if="marker.effective" class="mk-check" aria-hidden="true">✓</span>
          </span>
          <span class="mk-tag" :class="`tag-${marker.status}`">
            <template v-if="marker.effective">{{ marker.effective.valueCm }} 厘米</template>
            <template v-else-if="marker.credential">补测已领取</template>
            <template v-else>{{ statusText(marker.status) }}</template>
          </span>
        </button>

        <div class="map-compass" aria-hidden="true">北<span>↑</span></div>
      </div>

      <div class="map-legend" data-testid="map-legend">
        <span><i class="legend-dot dot-measured"></i>已测 · 原读数</span>
        <span><i class="legend-dot dot-not-arrived"></i>未到</span>
        <span><i class="legend-dot dot-blocked"></i>到场未测（积水）</span>
        <span><i class="legend-dot dot-water"></i>积水区</span>
      </div>
    </section>

    <section class="ho-panel point-sheet" data-testid="point-detail" :data-point="selected.code">
      <header class="sheet-head">
        <div class="sheet-title-wrap">
          <h3>{{ selected.name }}</h3>
          <p>{{ selected.desc }}</p>
        </div>
        <span class="ho-badge" :class="badgeClass(selectedStatus)" data-testid="point-status">
          {{ statusText(selectedStatus) }}
        </span>
      </header>

      <!-- 已测：展示原读数与实测时间，不可修改 -->
      <div v-if="selectedEff" class="measured-card" data-testid="measured-original">
        <div class="measured-reading" :data-testid="`original-reading-${selected.code}`">
          <strong>{{ selectedEff.valueCm }}</strong><span>厘米</span>
        </div>
        <dl class="measured-meta">
          <div>
            <dt>实测时间</dt>
            <dd data-testid="original-time">{{ formatTime(selectedEff.measuredAt) }}</dd>
          </div>
          <div>
            <dt>原经手人</dt>
            <dd>{{ selectedEff.handler }}</dd>
          </div>
          <div>
            <dt>采纳来源</dt>
            <dd>{{ sourceText(selectedEff) }}</dd>
          </div>
        </dl>
        <p class="lock-note">🔒 本轮原读数与实测时间已采纳锁定，不能修改；其他页面迟到的回报只作现场记录，不会覆盖它。</p>
      </div>

      <!-- 未到 / 到场未测且本轮尚无生效读数：领取补测凭据 -->
      <template v-if="!selectedEff">
        <p class="reason-box" :class="{ water: selected.seedStatus === 'arrived_blocked' }" data-testid="point-reason">
          <span class="reason-icon" aria-hidden="true">{{ selected.seedStatus === 'arrived_blocked' ? '💧' : '🚶' }}</span>
          <span>{{ selected.reason }}</span>
        </p>

        <div v-if="!selectedCred" class="claim-box" data-testid="claim-box">
          <label class="ho-field claim-handler">
            <span>接班人 / 经手人</span>
            <input v-model="claimHandler" data-testid="claim-handler" placeholder="填写接班人姓名" />
          </label>
          <button
            type="button"
            class="btn primary claim-btn"
            :data-testid="`claim-credential-${selected.code.toLowerCase()}`"
            data-hook="claim-credential"
            @click="doClaim"
          >
            领取补测凭据（{{ selected.code }}）
          </button>
          <p class="ho-panel-desc" style="margin: 8px 0 0">
            领取后生成原补测号；到场无信号时可先「保存本机观察」，之后凭原补测号在接班图或生长记录交回，不必照上一班备注重跑整块地。
          </p>
        </div>

        <div v-else class="credential-box" data-testid="credential-box">
          <div class="credential-no-row">
            <span class="credential-label">补测凭据 · 原补测号</span>
            <code class="credential-no" data-testid="credential-no">{{ selectedCred.no }}</code>
            <button type="button" class="btn ho-btn-sm" data-testid="copy-credential" @click="copyCredential">复制号</button>
          </div>
          <p class="credential-meta">
            持有人（原经手人）：<b>{{ selectedCred.holder }}</b> · 领取时间 {{ formatTime(selectedCred.issuedAt) }} · 指定点位
            <b>{{ selectedCred.pointCode }}</b>
          </p>

          <form class="ho-form-grid observation-form" @submit.prevent="doSaveLocal">
            <label class="ho-field">
              <span>实测读数（厘米）</span>
              <input
                v-model="obsValue"
                type="number"
                step="0.1"
                min="0"
                inputmode="decimal"
                placeholder="到场实测，如 24"
                data-testid="observation-value"
              />
            </label>
            <label class="ho-field">
              <span>实测时间</span>
              <input v-model="obsTime" type="datetime-local" data-testid="observation-time" />
            </label>
            <label class="ho-field full">
              <span>原经手人</span>
              <input v-model="obsHandler" data-testid="observation-handler" placeholder="记录该次实测的人" />
            </label>
            <div class="ho-form-actions">
              <button type="submit" class="btn primary" data-testid="save-local-observation">保存本机观察</button>
              <button
                type="button"
                class="btn"
                data-testid="map-submit-report"
                :disabled="!canSubmitFromMap"
                @click="doSubmitFromMap"
              >
                交回实测回报（接班图）
              </button>
            </div>
          </form>

          <div v-if="selectedLocal" class="ho-draft-item" data-testid="local-draft">
            <div class="ho-draft-title">
              📱 本机观察已保存
              <span class="ho-badge" :class="selectedLocal.reportId ? 'is-adopted' : 'is-blocked'">
                {{ selectedLocal.reportId ? '已交回' : '待交回' }}
              </span>
            </div>
            <div class="ho-meta">
              <span>{{ selectedLocal.pointCode }} 实测 <b>{{ selectedLocal.valueCm }} 厘米</b></span>
              <span>实测时间 <b>{{ formatTime(selectedLocal.measuredAt) }}</b></span>
              <span>经手人 <b>{{ selectedLocal.handler }}</b></span>
              <span>补测号 <b>{{ selectedLocal.credentialNo }}</b></span>
            </div>
          </div>
        </div>
      </template>

      <!-- 已采纳后，原补测凭据下的接班现场回报仍可交回 / 查看 -->
      <div v-if="selectedEff && selectedCred" class="late-return-box" data-testid="late-return-box">
        <h4>原补测号 {{ selectedCred.no }} 的接班实测回报</h4>
        <p class="ho-panel-desc">
          本轮 {{ selected.code }} 已采纳 {{ selectedEff.valueCm }} 厘米；接班人持凭据的现场回报单独交回、单独核对，不覆盖生效读数。
        </p>

        <div v-if="selectedFieldReports.length" class="ho-todo-list" data-testid="map-credential-reports">
          <article
            v-for="report in selectedFieldReports"
            :key="report.id"
            class="ho-todo-item"
            :data-testid="`map-field-report-${report.id}`"
            :data-status="report.status"
            :data-value="report.valueCm"
          >
            <div class="ho-todo-top">
              <span class="ho-reading">{{ report.valueCm }}<span class="unit">厘米</span></span>
              <span class="ho-badge" :class="report.status === 'pending' ? 'is-pending' : 'is-adopted'">
                {{ report.status === 'pending' ? '待核 · 接班现场回报' : report.status }}
              </span>
              <span class="ho-channel-tag" v-for="channel in report.channels" :key="channel">
                提交自{{ channelLabel(channel) }}
              </span>
            </div>
            <div class="ho-meta">
              <span>实测时间：<b>{{ formatTime(report.measuredAt) }}</b></span>
              <span>原经手人：<b>{{ report.handler }}</b></span>
              <span>回报号：<b>{{ report.no }}</b></span>
            </div>
          </article>
        </div>

        <form v-else class="ho-form-grid" @submit.prevent="doSubmitFromMap">
          <label class="ho-field">
            <span>接班实测读数（厘米）</span>
            <input v-model="obsValue" type="number" step="0.1" min="0" placeholder="如 24" data-testid="map-late-value" />
          </label>
          <label class="ho-field">
            <span>实测时间</span>
            <input v-model="obsTime" type="datetime-local" data-testid="map-late-time" />
          </label>
          <label class="ho-field full">
            <span>原经手人</span>
            <input v-model="obsHandler" data-testid="map-late-handler" placeholder="记录该次实测的人" />
          </label>
          <div class="ho-form-actions">
            <button type="submit" class="btn primary" data-testid="map-submit-late-report">交回接班人现场回报</button>
          </div>
        </form>
      </div>

      <div v-if="sheetFeedback" class="ho-feedback" :class="sheetFeedback.ok ? 'ok' : 'error'" role="status" data-testid="sheet-feedback">
        <span aria-hidden="true">{{ sheetFeedback.ok ? '✓' : '!' }}</span>
        <span>{{ sheetFeedback.message }}</span>
      </div>
    </section>

    <section class="ho-panel" data-testid="todo-panel">
      <h3 class="ho-panel-title">交班待办</h3>
      <p class="ho-panel-desc">
        实测回报与本轮采纳分别办理：「已采纳」是本轮唯一生效读数；「待核」可采纳或核对归档。
        回到接班图时，两个来源（接班图、生长记录）的回报都在这里分别办理。
      </p>
      <HandoverTodo />
    </section>

    <section class="ho-panel" data-testid="dispatch-panel">
      <h3 class="ho-panel-title">本轮派工与覆盖</h3>
      <ul class="dispatch-list">
        <li
          v-for="dispatch in dispatches"
          :key="dispatch.id"
          class="dispatch-item"
          :data-testid="`dispatch-${dispatch.pointCode.toLowerCase()}`"
          :data-point="dispatch.pointCode"
          :data-status="dispatch.status"
        >
          <div class="dispatch-top">
            <span class="ho-point-tag">{{ dispatch.pointCode }}</span>
            <strong>{{ dispatch.title }}</strong>
            <span class="ho-badge" :class="dispatchBadgeClass(dispatch.status)">{{ dispatchStatusText(dispatch.status) }}</span>
          </div>
          <p class="dispatch-reason">{{ dispatch.reason }}</p>
          <div class="ho-meta">
            <span v-if="dispatch.assignee">派工/经手人：<b>{{ dispatch.assignee }}</b></span>
            <span v-if="dispatch.credentialNo">原补测号：<b>{{ dispatch.credentialNo }}</b></span>
            <span v-if="dispatch.closeNote">办结说明：<b>{{ dispatch.closeNote }}</b></span>
          </div>
        </li>
      </ul>
      <p class="ho-rule-note" data-testid="dispatch-rule">
        派工纪律：每个点位本轮只办一轮。接班人凭凭据跑过 E2 后，即便 24 厘米回报迟到，也只交回核对；
        E2 已由前班 23 厘米采纳办结，班组不会再派出第三个人；E3 保留积水原因与补测入口。
      </p>
    </section>

    <footer class="ho-foot">
      <span>交班数据保存在本机浏览器，接班图与生长记录共用同一数据层</span>
      <button type="button" class="btn ghost ho-btn-sm" data-testid="handover-reset" @click="doReset">重置 A7 场景</button>
    </footer>

    <Transition name="ho-toast">
      <div v-if="toast" class="ho-toast" role="status" data-testid="ho-toast">{{ toast.text }}</div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import HandoverTodo from '@/handover/components/HandoverTodo.vue'
import { channelLabel, formatTime, nowInput } from '@/handover/format'
import { handoverState } from '@/handover/store'
import {
  claimCredential,
  coverageCounts,
  credentialForPoint,
  displayStatusOf,
  effectiveReport,
  localObservationFor,
  resetHandover,
  saveLocalObservation,
  submitFieldReport,
} from '@/handover/service'
import type { ActionOutcome, DispatchStatus, FieldReport, PointDisplayStatus } from '@/handover/types'

type FilterKey = 'all' | PointDisplayStatus

const selectedCode = ref('E1')
const mapFilter = ref<FilterKey>('all')

const claimHandler = ref('接班人')
const obsValue = ref('')
const obsTime = ref(nowInput())
const obsHandler = ref('接班人')

const sheetFeedback = ref<{ ok: boolean; message: string } | null>(null)
const toast = ref<{ text: string } | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | undefined

const round = computed(() => handoverState.round)
const plot = computed(() => handoverState.plot)
const dispatches = computed(() => handoverState.dispatches)
const counts = computed(() => coverageCounts(handoverState))

const coverageChips = computed(() => [
  { key: 'measured' as const, label: '已测', count: counts.value.measured, cls: 'chip-measured' },
  { key: 'not_arrived' as const, label: '未到', count: counts.value.notArrived, cls: 'chip-not' },
  { key: 'arrived_blocked' as const, label: '到场未测', count: counts.value.arrivedBlocked, cls: 'chip-blocked' },
])

const markers = computed(() =>
  handoverState.points.map((point) => ({
    ...point,
    status: displayStatusOf(point.code, handoverState),
    effective: effectiveReport(point.code, handoverState),
    credential: credentialForPoint(point.code, handoverState),
  })),
)

const selected = computed(
  () => handoverState.points.find((point) => point.code === selectedCode.value) ?? handoverState.points[0],
)
const selectedStatus = computed<PointDisplayStatus>(() => displayStatusOf(selected.value.code, handoverState))
const selectedEff = computed<FieldReport | undefined>(() => effectiveReport(selected.value.code, handoverState))
const selectedCred = computed(() => credentialForPoint(selected.value.code, handoverState))
const selectedLocal = computed(() =>
  selectedCred.value ? localObservationFor(selectedCred.value.no, handoverState) : undefined,
)
const selectedFieldReports = computed(() =>
  handoverState.reports.filter((report) => report.kind === 'field' && report.credentialNo === selectedCred.value?.no),
)

const canSubmitFromMap = computed(() =>
  Boolean(selectedCred.value && (String(obsValue.value ?? '').trim() || selectedLocal.value)),
)

watch(selectedCode, () => {
  sheetFeedback.value = null
  obsValue.value = ''
  obsTime.value = nowInput()
  obsHandler.value = selectedCred.value?.holder ?? claimHandler.value
})

function statusText(status: PointDisplayStatus): string {
  if (status === 'measured') return '已测'
  if (status === 'arrived_blocked') return '到场未测'
  return '未到'
}

function badgeClass(status: PointDisplayStatus): string {
  if (status === 'measured') return 'is-measured'
  if (status === 'arrived_blocked') return 'is-blocked'
  return 'is-not-arrived'
}

function dispatchStatusText(status: DispatchStatus): string {
  if (status === 'done') return '本轮已办结 · 停止派工'
  if (status === 'claimed') return '已领取 · 补测中'
  return '待领取'
}

function dispatchBadgeClass(status: DispatchStatus): string {
  if (status === 'done') return 'is-adopted'
  if (status === 'claimed') return 'is-pending'
  return 'is-not-arrived'
}

function sourceText(report: FieldReport): string {
  if (report.originChannel === 'seed') return '前班 08:10 巡测原读数（交班基线）'
  if (report.kind === 'shift') return `前班经生长记录补录并采纳（${report.no}）`
  return `补测凭据现场回报采纳（${report.no}）`
}

function selectPoint(code: string) {
  selectedCode.value = code
}

function toggleFilter(key: PointDisplayStatus) {
  mapFilter.value = mapFilter.value === key ? 'all' : key
}

function showToast(message: string) {
  toast.value = { text: message }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 6000)
}

function present(outcome: ActionOutcome) {
  sheetFeedback.value = { ok: outcome.ok, message: outcome.message }
  if (outcome.ok) showToast(outcome.message)
}

function doClaim() {
  const outcome = claimCredential({ pointCode: selected.value.code, handler: claimHandler.value })
  present(outcome)
  if (outcome.ok) {
    const credential = credentialForPoint(selected.value.code, handoverState)
    obsHandler.value = credential?.holder ?? claimHandler.value
    obsTime.value = nowInput()
  }
}

function doSaveLocal() {
  if (!selectedCred.value) return
  const outcome = saveLocalObservation({
    credentialNo: selectedCred.value.no,
    valueCm: obsValue.value,
    measuredAt: obsTime.value,
    handler: obsHandler.value,
  })
  present(outcome)
}

function doSubmitFromMap() {
  const credential = selectedCred.value
  if (!credential) return
  const draft = selectedLocal.value
  const value = String(obsValue.value ?? '').trim() || draft?.valueCm || ''
  const measuredAt = obsTime.value || draft?.measuredAt || nowInput()
  const handler = obsHandler.value.trim() || draft?.handler || credential.holder
  const outcome = submitFieldReport({
    credentialNo: credential.no,
    valueCm: value,
    measuredAt,
    handler,
    channel: 'map',
  })
  present(outcome)
}

async function copyCredential() {
  const no = selectedCred.value?.no
  if (!no) return
  try {
    await navigator.clipboard.writeText(no)
    showToast(`补测号 ${no} 已复制`)
  } catch {
    showToast(`补测号：${no}`)
  }
}

function doReset() {
  const outcome = resetHandover()
  selectedCode.value = 'E1'
  mapFilter.value = 'all'
  claimHandler.value = '接班人'
  obsValue.value = ''
  obsTime.value = nowInput()
  obsHandler.value = '接班人'
  sheetFeedback.value = null
  showToast(outcome.message)
}
</script>

<style scoped>
.ho-page {
  max-width: 620px;
  margin: 0 auto;
  padding-bottom: 40px;
}

.ho-hero {
  padding: 6px 2px 14px;
}

.ho-eyebrow {
  display: inline-block;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #175849;
  background: #dce9cc;
  border-radius: 999px;
  padding: 3px 10px;
  margin-bottom: 8px;
}

.ho-title {
  font-size: clamp(24px, 6vw, 32px);
  margin: 0 0 6px;
  color: #163e32;
  letter-spacing: -0.02em;
}

.ho-sub {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--muted, #50665e);
}

.ho-offline-tag {
  display: inline-block;
  margin-left: 6px;
  background: #e0f2fe;
  color: #075985;
  border-radius: 6px;
  padding: 1px 8px;
  font-size: 11.5px;
  font-weight: 700;
}

.ho-coverage {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin-bottom: 14px;
}

.ho-cov-chip {
  border: 1px solid var(--border, #cfdbd5);
  background: #fff;
  border-radius: 12px;
  padding: 10px 6px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  transition: transform 0.12s, box-shadow 0.12s, border-color 0.12s;
}

.ho-cov-chip:hover {
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgb(23 60 50 / 10%);
}

.ho-cov-chip.active {
  border-color: #175849;
  box-shadow: 0 0 0 2px rgb(23 88 73 / 18%);
}

.ho-cov-num {
  font: 700 24px/1.1 "IBM Plex Mono", ui-monospace, monospace;
}

.chip-measured .ho-cov-num { color: #15803d; }
.chip-not .ho-cov-num { color: #475569; }
.chip-blocked .ho-cov-num { color: #b45309; }

.ho-cov-label {
  font-size: 12.5px;
  font-weight: 700;
  color: #334e40;
}

.ho-map-card {
  padding: 12px;
}

.map-canvas {
  position: relative;
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid #cdd9cf;
  background: #eef4ea;
  touch-action: manipulation;
}

.map-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.map-marker {
  position: absolute;
  width: 46px;
  height: 52px;
  transform: translate(-50%, -50%);
  background: transparent;
  border: 0;
  padding: 0;
  cursor: pointer;
  z-index: 2;
  display: flex;
  align-items: flex-start;
  justify-content: center;
}

.mk-pin {
  position: relative;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 2.5px solid #fff;
  display: grid;
  place-items: center;
  box-shadow: 0 4px 10px rgb(15 40 30 / 30%);
  transition: transform 0.15s, box-shadow 0.15s;
}

.map-marker:hover .mk-pin,
.map-marker.selected .mk-pin {
  transform: scale(1.12);
  box-shadow: 0 0 0 5px rgb(23 88 73 / 22%), 0 4px 10px rgb(15 40 30 / 30%);
}

.map-marker.selected {
  z-index: 4;
}

.mk-code {
  font: 800 13px/1 "IBM Plex Mono", ui-monospace, monospace;
  color: #fff;
  letter-spacing: 0.02em;
}

.mk-check {
  position: absolute;
  right: -5px;
  top: -6px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #16a34a;
  color: #fff;
  font-size: 10px;
  font-weight: 900;
  display: grid;
  place-items: center;
  border: 2px solid #fff;
}

.marker-measured .mk-pin { background: linear-gradient(145deg, #22c55e, #15803d); }
.marker-not_arrived .mk-pin { background: linear-gradient(145deg, #94a3b8, #475569); }
.marker-arrived_blocked .mk-pin { background: linear-gradient(145deg, #f59e0b, #b45309); }

.mk-tag {
  position: absolute;
  top: 38px;
  left: 50%;
  transform: translateX(-50%);
  background: #fff;
  border: 1px solid var(--border, #cfdbd5);
  border-radius: 999px;
  padding: 1px 8px;
  font-size: 11px;
  font-weight: 800;
  white-space: nowrap;
  box-shadow: 0 2px 6px rgb(15 40 30 / 14%);
  color: #334155;
}

.tag-measured { color: #15803d; border-color: #b7e0c6; background: #f0fdf4; }
.tag-arrived_blocked { color: #b45309; border-color: #f0d9b5; background: #fffbeb; }

.mk-pulse {
  position: absolute;
  top: 18px;
  left: 50%;
  width: 36px;
  height: 36px;
  margin-left: -18px;
  border-radius: 50%;
  border: 3px solid rgb(217 119 6 / 55%);
  animation: ho-pulse 1.6s ease-out infinite;
  pointer-events: none;
}

@keyframes ho-pulse {
  0% { transform: scale(0.8); opacity: 0.9; }
  100% { transform: scale(2.1); opacity: 0; }
}

.map-marker.dim {
  opacity: 0.25;
  filter: grayscale(0.7);
}

.map-compass {
  position: absolute;
  top: 10px;
  right: 12px;
  background: rgb(255 255 255 / 88%);
  border: 1px solid #cdd9cf;
  border-radius: 8px;
  padding: 3px 8px;
  font-size: 12px;
  font-weight: 800;
  color: #173c32;
  display: flex;
  gap: 3px;
  align-items: center;
}

.map-compass span {
  color: #b42318;
  font-size: 14px;
}

.map-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  padding: 10px 4px 2px;
  font-size: 12px;
  color: #3f574c;
}

.map-legend span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.legend-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  display: inline-block;
  border: 2px solid #fff;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 12%);
}

.dot-measured { background: #16a34a; }
.dot-not-arrived { background: #64748b; }
.dot-blocked { background: #d97706; }
.dot-water { background: #38bdf8; }

.sheet-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 12px;
}

.sheet-title-wrap h3 {
  margin: 0 0 4px;
  font-size: 19px;
  color: #163e32;
}

.sheet-title-wrap p {
  margin: 0;
  font-size: 12.5px;
  color: var(--muted, #50665e);
  line-height: 1.6;
}

.measured-card {
  background: linear-gradient(160deg, #f0fdf4, #e7f4ec);
  border: 1px solid #b7e0c6;
  border-radius: 12px;
  padding: 14px;
}

.measured-reading {
  display: flex;
  align-items: baseline;
  gap: 6px;
  color: #14532d;
}

.measured-reading strong {
  font: 800 40px/1 "IBM Plex Mono", ui-monospace, monospace;
}

.measured-reading span {
  font-size: 15px;
  font-weight: 700;
}

.measured-meta {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 8px 14px;
  margin: 12px 0 0;
}

.measured-meta dt {
  font-size: 11.5px;
  color: var(--muted, #50665e);
  margin-bottom: 2px;
}

.measured-meta dd {
  margin: 0;
  font-size: 13.5px;
  font-weight: 700;
  color: #1f3d31;
}

.lock-note {
  margin: 12px 0 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: #166534;
}

.reason-box {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  border-radius: 10px;
  padding: 11px 12px;
  margin: 0 0 14px;
  font-size: 13.5px;
  line-height: 1.6;
  background: #f1f5f9;
  border: 1px solid #dde4ec;
  color: #334155;
}

.reason-box.water {
  background: #e0f2fe;
  border-color: #b9d7ea;
  color: #075985;
  font-weight: 600;
}

.reason-icon {
  font-size: 18px;
  line-height: 1.4;
}

.claim-handler {
  max-width: 280px;
  margin-bottom: 12px;
}

.claim-btn {
  width: 100%;
  min-height: 48px;
  font-size: 15px;
  font-weight: 700;
}

.credential-box {
  border: 1px solid #d7e3da;
  border-radius: 12px;
  padding: 14px;
  background: #fbfdfb;
}

.credential-no-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}

.credential-label {
  font-size: 12px;
  color: var(--muted, #50665e);
  font-weight: 700;
}

.credential-no {
  font: 800 15px/1.4 "IBM Plex Mono", ui-monospace, monospace;
  color: #163e32;
  background: #dce9cc;
  border-radius: 8px;
  padding: 6px 10px;
  letter-spacing: 0.02em;
  word-break: break-all;
}

.credential-meta {
  margin: 0 0 12px;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--muted, #50665e);
}

.observation-form {
  margin-top: 4px;
}

.late-return-box {
  margin-top: 14px;
  border-top: 1px dashed var(--border, #cfdbd5);
  padding-top: 14px;
}

.late-return-box h4 {
  margin: 0 0 6px;
  font-size: 14.5px;
  color: #163e32;
}

.dispatch-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.dispatch-item {
  border: 1px solid var(--border, #cfdbd5);
  border-radius: 10px;
  padding: 11px 12px;
  background: #fbfcfb;
}

.dispatch-item[data-status='done'] {
  border-left: 4px solid #15803d;
}

.dispatch-item[data-status='claimed'] {
  border-left: 4px solid #d97706;
}

.dispatch-item[data-status='open'] {
  border-left: 4px solid #94a3b8;
}

.dispatch-top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.dispatch-top strong {
  font-size: 14px;
  color: #1f3d31;
}

.dispatch-reason {
  margin: 6px 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--muted, #50665e);
}

.ho-rule-note {
  margin: 12px 0 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: #f6f1e7;
  border: 1px solid #e4d6b8;
  color: #6b4e16;
  font-size: 12.5px;
  line-height: 1.7;
}

.ho-foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 8px 4px;
  font-size: 12px;
  color: var(--muted, #50665e);
}

.ho-toast {
  position: fixed;
  left: 50%;
  bottom: 22px;
  transform: translateX(-50%);
  max-width: min(560px, calc(100vw - 28px));
  background: #173c32;
  color: #f2f7f3;
  border-radius: 12px;
  padding: 12px 16px;
  font-size: 13.5px;
  line-height: 1.6;
  box-shadow: 0 16px 40px rgb(0 0 0 / 30%);
  z-index: 80;
}

.ho-toast-enter-active,
.ho-toast-leave-active {
  transition: opacity 0.25s, transform 0.25s;
}

.ho-toast-enter-from,
.ho-toast-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(12px);
}

@media (max-width: 560px) {
  .ho-panel {
    padding: 14px;
  }
  .ho-map-card {
    padding: 10px;
  }
  .credential-no-row .btn {
    margin-left: auto;
  }
}
</style>
