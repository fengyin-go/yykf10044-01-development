<template>
  <section class="ho-todo" data-testid="handover-todo">
    <div class="ho-group-head">
      <span>交班待办 · 已采纳</span>
      <span class="ho-count-pill is-adopted" data-testid="todo-adopted-count">{{ groups.adopted.length }}</span>
    </div>
    <div class="ho-todo-list" data-testid="todo-group-adopted">
      <article
        v-for="report in groups.adopted"
        :key="report.id"
        class="ho-todo-item"
        :data-testid="`todo-adopted-item-${report.id}`"
        data-hook="todo-adopted-item"
        :data-report-id="report.id"
        :data-point="report.pointCode"
        :data-value="report.valueCm"
        :data-status="report.status"
      >
        <div class="ho-todo-top">
          <span class="ho-point-tag">{{ report.pointCode }}</span>
          <span class="ho-reading">{{ report.valueCm }}<span class="unit">厘米</span></span>
          <span class="ho-badge is-adopted">已采纳 · 本轮生效</span>
          <span v-if="report.immutable" class="ho-badge is-lock">🔒 原读数锁定</span>
          <span class="ho-badge" :class="report.kind === 'field' ? 'is-field' : 'is-shift'">
            {{ report.kind === 'field' ? '凭据现场回报' : '前班补录' }}
          </span>
        </div>
        <div class="ho-meta">
          <span>实测时间：<b>{{ formatTime(report.measuredAt) }}</b></span>
          <span>原经手人：<b>{{ report.handler }}</b></span>
          <span>回报号：<b>{{ report.no }}</b></span>
          <span v-if="report.credentialNo">原补测号：<b>{{ report.credentialNo }}</b></span>
          <span class="ho-channel-tag" v-for="channel in report.channels" :key="channel">
            提交自{{ channelLabel(channel) }}
          </span>
        </div>
        <p v-if="report.note" class="ho-hint" style="color: var(--muted)">{{ report.note }}</p>
      </article>
      <div v-if="!groups.adopted.length" class="ho-empty">暂无已采纳读数</div>
    </div>

    <div class="ho-group-head">
      <span>交班待办 · 待核回报</span>
      <span class="ho-count-pill is-pending" data-testid="todo-pending-count">{{ groups.pending.length }}</span>
    </div>
    <div class="ho-todo-list" data-testid="todo-group-pending">
      <article
        v-for="report in groups.pending"
        :key="report.id"
        class="ho-todo-item"
        :data-testid="`todo-pending-item-${report.id}`"
        data-hook="todo-pending-item"
        :data-report-id="report.id"
        :data-point="report.pointCode"
        :data-value="report.valueCm"
        :data-credential="report.credentialNo ?? ''"
        :data-status="report.status"
      >
        <div class="ho-todo-top">
          <span class="ho-point-tag">{{ report.pointCode }}</span>
          <span class="ho-reading">{{ report.valueCm }}<span class="unit">厘米</span></span>
          <span class="ho-badge is-pending">待核</span>
          <span class="ho-badge" :class="report.kind === 'field' ? 'is-field' : 'is-shift'">
            {{ report.kind === 'field' ? '凭据现场回报' : '前班补录' }}
          </span>
          <span class="ho-channel-tag" v-for="channel in report.channels" :key="channel">
            {{ channelLabel(channel) }}
          </span>
        </div>
        <div class="ho-meta">
          <span>实测时间：<b>{{ formatTime(report.measuredAt) }}</b></span>
          <span>原经手人：<b>{{ report.handler }}</b></span>
          <span>回报号：<b>{{ report.no }}</b></span>
          <span v-if="report.credentialNo">原补测号：<b>{{ report.credentialNo }}</b></span>
        </div>
        <p v-if="blockedByAdopted(report)" class="ho-hint" data-testid="adopt-block-hint">
          {{ report.pointCode }} 本轮已采纳 {{ existingAdopted(report)?.valueCm }} 厘米（{{ formatTime(existingAdopted(report)?.measuredAt) }}）为唯一生效读数；
          本回报为迟到/重复现场回报，不能覆盖、不重开派工，可核对归档留存。
        </p>
        <div class="ho-todo-actions">
          <button
            type="button"
            class="btn primary ho-btn-sm"
            :data-testid="`adopt-report-${report.id}`"
            data-hook="adopt-report"
            :data-report-id="report.id"
            :data-point="report.pointCode"
            :disabled="Boolean(blockedByAdopted(report))"
            @click="onAdopt(report.id)"
          >
            采纳为本轮读数
          </button>
          <button
            type="button"
            class="btn ho-btn-sm"
            :data-testid="`archive-report-${report.id}`"
            @click="onArchive(report.id)"
          >
            核对归档
          </button>
          <button
            type="button"
            class="btn ghost ho-btn-sm"
            :data-testid="`reject-report-${report.id}`"
            @click="onReject(report.id)"
          >
            退回补正
          </button>
        </div>
      </article>
      <div v-if="!groups.pending.length" class="ho-empty" data-testid="todo-pending-empty">
        暂无待核回报；生长记录或接班图交回的实测回报会先写到这里
      </div>
    </div>

    <details v-if="groups.archived.length" class="ho-archived" data-testid="todo-group-archived">
      <summary class="ho-group-head" style="cursor: pointer">
        <span>已核对留存 / 退回</span>
        <span class="ho-count-pill">{{ groups.archived.length }}</span>
      </summary>
      <div class="ho-todo-list">
        <article v-for="report in groups.archived" :key="report.id" class="ho-todo-item" :data-status="report.status">
          <div class="ho-todo-top">
            <span class="ho-point-tag">{{ report.pointCode }}</span>
            <span class="ho-reading">{{ report.valueCm }}<span class="unit">厘米</span></span>
            <span class="ho-badge" :class="report.status === 'rejected' ? 'is-pending' : 'is-archived'">
              {{ report.status === 'rejected' ? '已退回' : '已核对留存' }}
            </span>
            <span v-if="report.credentialNo" class="ho-meta" style="margin: 0">补测号 {{ report.credentialNo }}</span>
          </div>
          <div class="ho-meta">
            <span>实测时间：<b>{{ formatTime(report.measuredAt) }}</b></span>
            <span>经手人：<b>{{ report.handler }}</b></span>
          </div>
          <p v-if="report.reviewNote" class="ho-hint" style="color: var(--muted)">{{ report.reviewNote }}</p>
        </article>
      </div>
    </details>

    <div v-if="feedback" class="ho-feedback" :class="feedback.ok ? 'ok' : 'error'" role="status" data-testid="todo-feedback">
      <span aria-hidden="true">{{ feedback.ok ? '✓' : '!' }}</span>
      <span>{{ feedback.message }}</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import {
  adoptReport,
  archiveReport,
  effectiveReport,
  rejectReport,
  todoGroups,
} from '@/handover/service'
import { channelLabel, formatTime } from '@/handover/format'
import type { FieldReport } from '@/handover/types'

const groups = computed(() => todoGroups())
const feedback = ref<{ ok: boolean; message: string } | null>(null)
let feedbackTimer: ReturnType<typeof setTimeout> | undefined

function showFeedback(outcome: { ok: boolean; message: string }) {
  feedback.value = { ok: outcome.ok, message: outcome.message }
  if (feedbackTimer) clearTimeout(feedbackTimer)
  feedbackTimer = setTimeout(() => {
    feedback.value = null
  }, 6000)
}

function existingAdopted(report: FieldReport): FieldReport | undefined {
  return effectiveReport(report.pointCode)
}

/** 该待核回报是否会与已采纳的本轮读数冲突（同点已有唯一生效值）。 */
function blockedByAdopted(report: FieldReport): boolean {
  const adopted = existingAdopted(report)
  return Boolean(adopted && adopted.id !== report.id)
}

function onAdopt(id: string) {
  showFeedback(adoptReport(id))
}

function onArchive(id: string) {
  showFeedback(archiveReport(id))
}

function onReject(id: string) {
  showFeedback(rejectReport(id))
}
</script>
