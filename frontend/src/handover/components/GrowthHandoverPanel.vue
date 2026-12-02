<template>
  <section class="ho-panel growth-handover" data-testid="growth-handover-panel">
    <h3 class="ho-panel-title">🌱 巡测交班 · 补测凭据与交班待办</h3>
    <p class="ho-panel-desc">
      不在同一台手机操作时，生长记录里的实测回报先写入交班待办；回到接班图可分别办理「已采纳」和「待核」。
      接班人用补测凭据登记指定点位，实测结果回写巡测待办；同一次实测从本页与接班图同时提交，按原补测号只接纳一份。
    </p>

    <div class="growth-forms">
      <form class="ho-subcard" data-testid="growth-field-form" @submit.prevent="submitField">
        <h4 class="ho-subcard-title">接班人凭补测号交回现场回报</h4>
        <div class="ho-inline-credential">
          <input
            v-model="credentialInput"
            list="ho-credential-list"
            placeholder="输入或选择原补测号，如 BC-A7-E2-20261202-01"
            data-testid="growth-credential-no"
            aria-label="补测凭据号"
          />
          <button type="button" class="btn" data-testid="growth-load-credential" @click="loadCredential">
            读取凭据
          </button>
        </div>
        <datalist id="ho-credential-list">
          <option v-for="credential in credentials" :key="credential.no" :value="credential.no">
            {{ credential.pointCode }} · {{ credential.holder }}
          </option>
        </datalist>
        <p class="cred-point-line" data-testid="growth-credential-point">
          指定点位：<b>{{ loadedCredential?.pointCode ?? '未读取' }}</b>
          <span v-if="loadedCredential"> · 持有人 {{ loadedCredential.holder }}</span>
        </p>

        <div class="ho-form-grid">
          <label class="ho-field">
            <span>实测读数（厘米）</span>
            <input
              v-model="fieldValue"
              type="number"
              step="0.1"
              min="0"
              inputmode="decimal"
              placeholder="如 24"
              data-testid="growth-value"
            />
          </label>
          <label class="ho-field">
            <span>实测时间</span>
            <input v-model="fieldTime" type="datetime-local" data-testid="growth-measured-at" />
          </label>
          <label class="ho-field full">
            <span>原经手人</span>
            <input v-model="fieldHandler" placeholder="原经手人姓名" data-testid="growth-handler" />
          </label>
          <div class="ho-form-actions">
            <button type="submit" class="btn primary" data-testid="growth-submit-report">交回实测回报</button>
            <button type="button" class="btn" data-testid="growth-fill-draft" @click="fillFromDraft">
              带出本机观察
            </button>
          </div>
        </div>
      </form>

      <form class="ho-subcard" data-testid="growth-shift-form" @submit.prevent="submitShiftOnly">
        <h4 class="ho-subcard-title">前班补录本轮读数（登记并采纳）</h4>
        <div class="ho-form-grid">
          <label class="ho-field">
            <span>指定点位</span>
            <select v-model="shiftPoint" data-testid="growth-shift-point">
              <option v-for="point in points" :key="point.code" :value="point.code">
                {{ point.code }} · {{ point.name }}
              </option>
            </select>
          </label>
          <label class="ho-field">
            <span>补录读数（厘米）</span>
            <input
              v-model="shiftValue"
              type="number"
              step="0.1"
              min="0"
              inputmode="decimal"
              placeholder="如 23"
              data-testid="growth-shift-value"
            />
          </label>
          <label class="ho-field">
            <span>实测时间</span>
            <input v-model="shiftTime" type="datetime-local" data-testid="growth-shift-measured-at" />
          </label>
          <label class="ho-field">
            <span>经手人</span>
            <input v-model="shiftHandler" data-testid="growth-shift-handler" />
          </label>
          <div class="ho-form-actions">
            <button type="submit" class="btn primary" data-testid="growth-register-shift">
              登记补录（待采纳）
            </button>
            <button type="button" class="btn" data-testid="growth-register-adopt" @click="submitShiftAndAdopt">
              登记并采纳
            </button>
          </div>
        </div>
      </form>
    </div>

    <template v-if="drafts.length">
      <div class="ho-group-head">
        <span>本机观察（无信号时保存，待凭补测号交回）</span>
        <span class="ho-count-pill is-pending" data-testid="local-outbox-count">{{ drafts.length }}</span>
      </div>
      <div data-testid="local-outbox">
        <div
          v-for="draft in drafts"
          :key="draft.credentialNo"
          class="ho-draft-item"
          :data-testid="`local-draft-${draft.credentialNo}`"
        >
          <div class="ho-draft-title">
            📱 {{ draft.pointCode }} · {{ draft.valueCm }} 厘米 · {{ formatTime(draft.measuredAt) }}
            <span class="ho-badge" :class="draft.reportId ? 'is-adopted' : 'is-blocked'">
              {{ draft.reportId ? '已交回' : '本机已存' }}
            </span>
          </div>
          <div class="ho-meta">
            <span>原补测号：<b>{{ draft.credentialNo }}</b></span>
            <span>原经手人：<b>{{ draft.handler }}</b></span>
            <span>保存于 {{ formatTime(draft.savedAt) }}</span>
          </div>
          <div class="ho-todo-actions">
            <button
              type="button"
              class="btn ho-btn-sm"
              :data-testid="`growth-use-draft-${draft.credentialNo}`"
              @click="useDraft(draft.credentialNo)"
            >
              凭原补测号填入交回表单
            </button>
          </div>
        </div>
      </div>
    </template>

    <HandoverTodo />

    <div v-if="message" class="ho-feedback" :class="message.ok ? 'ok' : 'error'" role="status" data-testid="growth-panel-message">
      <span aria-hidden="true">{{ message.ok ? '✓' : '!' }}</span>
      <span>{{ message.message }}</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'

import HandoverTodo from '@/handover/components/HandoverTodo.vue'
import { formatTime, nowInput } from '@/handover/format'
import { handoverState } from '@/handover/store'
import {
  findCredential,
  localObservationFor,
  registerAndAdoptShiftReport,
  registerShiftReport,
  submitFieldReport,
  syncGrowthRows,
} from '@/handover/service'
import { listRows } from '@/data/local-store'
import type { ActionOutcome } from '@/handover/types'

const credentials = computed(() => handoverState.credentials)
const points = computed(() => handoverState.points)
const drafts = computed(() => handoverState.localObservations)

const credentialInput = ref('')
const fieldValue = ref('')
const fieldTime = ref(nowInput())
const fieldHandler = ref('')

const shiftPoint = ref('E2')
const shiftValue = ref('')
const shiftTime = ref(nowInput())
const shiftHandler = ref('前班记录员')

const message = ref<{ ok: boolean; message: string } | null>(null)

const loadedCredential = computed(() => (credentialInput.value.trim() ? findCredential(credentialInput.value, handoverState) : undefined))

function setMessage(outcome: ActionOutcome) {
  message.value = { ok: outcome.ok, message: outcome.message }
}

/** 读取凭据：带出指定点位、持有人；若本机已有该补测号观察，一并带出读数与实测时间。 */
function loadCredential() {
  const credential = findCredential(credentialInput.value, handoverState)
  if (!credential) {
    setMessage({ ok: false, message: `没有找到补测号「${credentialInput.value}」，请先在接班图领取该点位凭据` })
    return
  }
  credentialInput.value = credential.no
  fieldHandler.value = credential.holder
  const draft = localObservationFor(credential.no, handoverState)
  if (draft) {
    fieldValue.value = String(draft.valueCm)
    fieldTime.value = draft.measuredAt.length === 16 ? draft.measuredAt : nowInput()
    fieldHandler.value = draft.handler
    setMessage({ ok: true, message: `已凭原补测号 ${credential.no} 读出 ${credential.pointCode} 的本机观察：${draft.valueCm} 厘米 / ${formatTime(draft.measuredAt)} / ${draft.handler}，可直接交回。` })
  } else {
    fieldTime.value = nowInput()
    setMessage({ ok: true, message: `已读取补测号 ${credential.no}，指定点位 ${credential.pointCode}，经手人 ${credential.holder}；请填写实测读数与时间。` })
  }
}

function fillFromDraft() {
  if (!loadedCredential.value) {
    setMessage({ ok: false, message: '请先输入并读取有效的原补测号' })
    return
  }
  const draft = localObservationFor(loadedCredential.value.no, handoverState)
  if (!draft) {
    setMessage({ ok: false, message: '该补测号还没有保存在本机的观察记录，可直接在上方填写实测结果' })
    return
  }
  fieldValue.value = String(draft.valueCm)
  fieldTime.value = draft.measuredAt
  fieldHandler.value = draft.handler
  setMessage({ ok: true, message: `已带出本机观察：${draft.pointCode} ${draft.valueCm} 厘米（${formatTime(draft.measuredAt)}）` })
}

function useDraft(credentialNo: string) {
  credentialInput.value = credentialNo
  loadCredential()
}

function submitField() {
  const outcome = submitFieldReport({
    credentialNo: credentialInput.value,
    valueCm: fieldValue.value,
    measuredAt: fieldTime.value,
    handler: fieldHandler.value,
    channel: 'growth',
  })
  setMessage(outcome)
}

function submitShiftOnly() {
  const outcome = registerShiftReport({
    pointCode: shiftPoint.value,
    valueCm: shiftValue.value,
    measuredAt: shiftTime.value,
    handler: shiftHandler.value,
  })
  setMessage(outcome)
}

function submitShiftAndAdopt() {
  const outcome = registerAndAdoptShiftReport({
    pointCode: shiftPoint.value,
    valueCm: shiftValue.value,
    measuredAt: shiftTime.value,
    handler: shiftHandler.value,
  })
  setMessage(outcome)
}

/** 通用生长记录工作台中「确认生长」的已确认行，联动为前班补录并采纳（按行 id 幂等）。 */
function reconcileGrowthRows() {
  try {
    syncGrowthRows(listRows('growth'))
  } catch {
    // 联动失败不影响生长记录主流程。
  }
}

function onEntriesChanged() {
  reconcileGrowthRows()
}

onMounted(() => {
  reconcileGrowthRows()
  window.addEventListener('nursery-marker:entries-changed', onEntriesChanged)
})

onUnmounted(() => {
  window.removeEventListener('nursery-marker:entries-changed', onEntriesChanged)
})
</script>

<style scoped>
.growth-forms {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 6px;
}

.ho-subcard {
  border: 1px solid var(--border, #cfdbd5);
  border-radius: 12px;
  padding: 14px;
  background: #fbfdfb;
}

.ho-subcard-title {
  margin: 0 0 10px;
  font-size: 14.5px;
  color: #163e32;
  line-height: 1.5;
}

.cred-point-line {
  margin: 8px 0 10px;
  font-size: 12.5px;
  color: var(--muted, #50665e);
}

@media (max-width: 720px) {
  .growth-forms {
    grid-template-columns: 1fr;
  }
}
</style>
