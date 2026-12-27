import type {CaseFlow} from '#kernel/flow'
import type {Receipt} from './controller.ts'

export const DEMO_STORAGE_KEY = 'portcore.demo.state.v1'
export const DEMO_SCHEMA_VERSION = 1 as const
export const DEFAULT_DEMO_NOW = '2026-12-23T12:10:00+08:00'

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface PersistedDemoSnapshot {
  schemaVersion: typeof DEMO_SCHEMA_VERSION
  savedAt: string
  demoNow: string
  expandedCaseId: string | null
  activeCaseId: string
  activeTab: 'process' | 'evidence' | 'records'
  theme: 'light' | 'dark'
  cursors: Record<string, number>
  appendedReceipts: Record<string, Receipt[]>
  flows: Record<string, CaseFlow>
  journal: Record<string, unknown>[]
  observations: Record<string, unknown>[]
}

export function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    return window.localStorage
  } catch {
    return null
  }
}

export function loadPersistedDemoState(
  storage: StorageLike | null,
  validCaseIds: readonly string[]
): PersistedDemoSnapshot | null {
  if (!storage) return null
  try {
    const raw = storage.getItem(DEMO_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PersistedDemoSnapshot> | null
    if (!parsed || typeof parsed !== 'object') return null
    if (parsed.schemaVersion !== DEMO_SCHEMA_VERSION) return null
    const idSet = new Set(validCaseIds)
    const activeCaseId =
      typeof parsed.activeCaseId === 'string' && idSet.has(parsed.activeCaseId)
        ? parsed.activeCaseId
        : validCaseIds[0] ?? ''
    const expandedCaseId =
      typeof parsed.expandedCaseId === 'string' && idSet.has(parsed.expandedCaseId)
        ? parsed.expandedCaseId
        : null
    const activeTab =
      parsed.activeTab === 'evidence' || parsed.activeTab === 'records'
        ? parsed.activeTab
        : 'process'
    const theme = parsed.theme === 'dark' ? 'dark' : 'light'

    const cursors: Record<string, number> = {}
    if (parsed.cursors && typeof parsed.cursors === 'object') {
      for (const [k, v] of Object.entries(parsed.cursors)) {
        if (idSet.has(k) && typeof v === 'number' && Number.isInteger(v) && v >= 0) {
          cursors[k] = v
        }
      }
    }

    const appendedReceipts: Record<string, Receipt[]> = {}
    if (parsed.appendedReceipts && typeof parsed.appendedReceipts === 'object') {
      for (const [k, v] of Object.entries(parsed.appendedReceipts)) {
        if (idSet.has(k) && Array.isArray(v)) {
          appendedReceipts[k] = v.filter(
            (r): r is Receipt =>
              Boolean(
                r &&
                  typeof r === 'object' &&
                  r.caseId === k &&
                  typeof r.eventId === 'string' &&
                  typeof r.kind === 'string' &&
                  typeof r.occurredAt === 'string' &&
                  typeof r.receivedAt === 'string'
              )
          )
        }
      }
    }

    const flows: Record<string, CaseFlow> = {}
    if (parsed.flows && typeof parsed.flows === 'object') {
      for (const [k, v] of Object.entries(parsed.flows)) {
        if (
          idSet.has(k) &&
          v &&
          typeof v === 'object' &&
          v.caseId === k &&
          Array.isArray(v.receipts) &&
          Array.isArray(v.actions) &&
          Array.isArray(v.bills)
        ) {
          flows[k] = v
        }
      }
    }

    const journal = Array.isArray(parsed.journal)
      ? parsed.journal.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      : []
    const observations = Array.isArray(parsed.observations)
      ? parsed.observations.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      : []

    const demoNow =
      typeof parsed.demoNow === 'string' &&
      /(Z|[+-]\d\d:\d\d)$/.test(parsed.demoNow) &&
      Number.isFinite(Date.parse(parsed.demoNow))
        ? parsed.demoNow
        : DEFAULT_DEMO_NOW

    return {
      schemaVersion: DEMO_SCHEMA_VERSION,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : demoNow,
      demoNow,
      expandedCaseId,
      activeCaseId,
      activeTab,
      theme,
      cursors,
      appendedReceipts,
      flows,
      journal,
      observations,
    }
  } catch {
    return null
  }
}

export function savePersistedDemoState(
  storage: StorageLike | null,
  snapshot: PersistedDemoSnapshot
): boolean {
  if (!storage) return false
  try {
    storage.setItem(DEMO_STORAGE_KEY, JSON.stringify(snapshot))
    return true
  } catch {
    return false
  }
}

export function clearPersistedDemoState(storage: StorageLike | null): boolean {
  if (!storage) return false
  try {
    // ONLY removes PortCore's own versioned key; never clears unrelated site storage.
    storage.removeItem(DEMO_STORAGE_KEY)
    return true
  } catch {
    return false
  }
}
