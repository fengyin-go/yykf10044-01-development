import { reactive } from 'vue'

import { buildSeedState } from './seed'
import type { HandoverState } from './types'

// 接班巡测图的独立持久化键；与通用工作台的 nursery-marker:entries 互不影响。
export const HANDOVER_STORAGE_KEY = 'nursery-marker:handover:v1'

function cloneSeed(): HandoverState {
  return JSON.parse(JSON.stringify(buildSeedState())) as HandoverState
}

/** 直接从 localStorage 读取最新状态（跨标签页 / 两个页面同时提交时也能拿到最新值）。 */
export function readPersistedState(): HandoverState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return cloneSeed()
  }
  const raw = window.localStorage.getItem(HANDOVER_STORAGE_KEY)
  if (!raw) {
    const seed = cloneSeed()
    try {
      window.localStorage.setItem(HANDOVER_STORAGE_KEY, JSON.stringify(seed))
    } catch {
      // 隐私模式 / 存储不可用时退化为内存种子，页面内仍可完成流程。
    }
    return seed
  }
  try {
    const parsed = JSON.parse(raw) as HandoverState
    if (!parsed || parsed.schema !== 1 || !Array.isArray(parsed.points) || !parsed.round) {
      return cloneSeed()
    }
    return parsed
  } catch {
    return cloneSeed()
  }
}

/** 组件直接使用的响应式单例；所有动作经 service 落盘后用最新状态整体同步。 */
export const handoverState = reactive<HandoverState>(readPersistedState())

export function writePersistedState(state: HandoverState): void {
  state.updatedAt = new Date().toISOString()
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(HANDOVER_STORAGE_KEY, JSON.stringify(state))
    // 同标签页内的其它组件通过自定义事件感知；跨标签页由 storage 事件处理。
    window.dispatchEvent(new CustomEvent('handover:change'))
  }
}

/** 用持久化中的最新数据替换响应式单例。 */
export function syncReactiveState(next: HandoverState): void {
  Object.assign(handoverState, next)
}

/** 重新从存储读取并同步（storage 事件 / 页面重新可见时调用）。 */
export function reloadHandoverState(): void {
  syncReactiveState(readPersistedState())
}

/** 重置回 A7 / E1-E3 的初始交班场景。 */
export function resetHandoverState(): HandoverState {
  const seed = cloneSeed()
  writePersistedState(seed)
  syncReactiveState(seed)
  return seed
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === HANDOVER_STORAGE_KEY) {
      reloadHandoverState()
    }
    if (event.key === 'nursery-marker:entries') {
      window.dispatchEvent(new CustomEvent('growth-rows-changed'))
    }
  })
  // 回到页面时再核对一次，覆盖移动端切后台等场景。
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') reloadHandoverState()
  })
}
