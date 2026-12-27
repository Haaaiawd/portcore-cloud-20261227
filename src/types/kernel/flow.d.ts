import type { KernelReceipt } from './core.d.ts'

export type FlowReceipt = KernelReceipt

export interface ProposalPermit {
  state: 'verified' | 'failed' | 'pending' | string
}

export interface ProposalSpace {
  state: 'confirmed' | 'waitlist' | 'pending' | 'unknown' | 'expired' | string
}

export interface FlowProposal {
  version: number
  operation: string
  scope: string[]
  amount: number | null
  budget: number | null
  currency: string
  payer: string
  deliveryDate: string | null
  space: ProposalSpace
  permits: Record<string, ProposalPermit>
  [key: string]: unknown
}

export interface BillAuthorization {
  proposalVersion: number
  operation: string
  scope: string[]
  amount: number | null
  currency: string
  payer: string
  deliveryDate: string | null
  status: 'full' | 'partial' | 'refused' | 'ambiguous' | 'pending' | 'expired' | string
  agreed?: string[]
  replyDeadline: string | null
  source?: {
    evidenceId: string
    text: string
    at: string
  }
}

export interface FlowBill {
  billId: string
  affected: boolean
  authorization?: BillAuthorization | null
  [key: string]: unknown
}

export interface ExecutionDecision {
  allowed: boolean
  reasons: string[]
  missingEvidence: string[]
  operationId: string | null
  duplicate: boolean
  checks: Record<string, unknown>
}

export interface FlowAction {
  id: string
  type: string
  action: string
  at: string
  actor?: string
  billId?: string
  reason?: string
  note?: string
  result?: string
  candidate?: string
  path?: (boolean | null)[]
  evidenceIds?: string[]
  allowed?: boolean
  reasons?: string[]
  request?: {
    key: string
    type?: string
    shared?: boolean
    operation: string
    scope: string[]
    billIds: string[]
    submittedAt?: string
    proposalVersion: number
  }
  decision?: ExecutionDecision
  event?: {
    operationId: string
    [key: string]: unknown
  }
  authorization?: BillAuthorization
  [key: string]: unknown
}

export interface FlowSeed {
  caseId: string
  boxId: string | null
  proposal: FlowProposal
  bills: FlowBill[]
  evidenceStore: unknown[]
}

export interface CaseFlow extends FlowSeed {
  receipts: FlowReceipt[]
  actions: FlowAction[]
}

export interface FlowManualStatus {
  state: string
  current: boolean
  stale: boolean
  reviewRequired: boolean
  [key: string]: unknown
}

export interface FlowManualView extends FlowAction {
  result: string
  current: boolean
  stale: boolean
  reviewRequired: boolean
}

export interface TrackingMilestone {
  key: string
  label: string
  state: string
  owner: string
  plannedAt: string | null
  actualAt: string | null
  evidenceId: string | null
}

export interface FlowTracking {
  connection: {
    state: string
    plannedAt: string | null
    actualAt: string | null
    evidenceId: string | null
  }
  milestones: TrackingMilestone[]
  exception: {
    kind: string
    eventId: string
    evidenceId: string
    receivedAt: string
    text: unknown
  } | null
  reassessmentRequired: boolean
  signEvidenceId: string | null
}

export interface FlowTimelineItem {
  id: string
  type: string
  kind?: string
  action?: string
  at: string
  occurredAt?: string
  source?: string
  eventId?: string
  actor?: string
  text: string
  actual?: boolean
  allowed?: boolean
  seq: number
}

export interface FlowProjection {
  caseId: string
  boxId: string | null
  asOf: string
  stage: string
  closed: boolean
  paused: boolean
  manual: FlowManualView | null
  manualStatus: FlowManualStatus
  replay: {
    stage: string | undefined
    current: FlowReceipt | null
    records: FlowReceipt[]
    revision: number
    incidents: FlowReceipt[]
    bills: Record<string, FlowReceipt[]>
    conflicts: FlowReceipt[]
    pending: string[]
    evidenceIds: string[]
  }
  receipts: FlowReceipt[]
  actions: FlowAction[]
  bills: FlowBill[]
  executions: Record<string, unknown>[]
  tracking: FlowTracking
  timeline: FlowTimelineItem[]
  nextOwner: string
  blockers: string[]
  evidenceIds: string[]
  revision: number
}

export interface ActionMutationResult {
  flow: CaseFlow
  duplicate: boolean
  action?: FlowAction
}

export function createFlow(seed: FlowSeed): CaseFlow
export function appendReceipt(flow: CaseFlow, receipt: FlowReceipt): CaseFlow
export function confirmRoute(
  flow: CaseFlow,
  input: {
    id: string
    at: string
    actor: string
    answers: (boolean | null)[]
    note: string
    evidenceIds: string[]
  }
): ActionMutationResult & { result: string; error: string }
export function recordAuthorization(
  flow: CaseFlow,
  input: {
    id: string
    billId: string
    at: string
    actor: string
    authorization: BillAuthorization
  }
): ActionMutationResult
export function reviewExecutionForFlow(
  flow: CaseFlow,
  request: {
    key: string
    type: string
    shared: boolean
    operation: string
    scope: string[]
    billIds: string[]
    submittedAt: string
    proposalVersion: number
  }
): ActionMutationResult & { decision: ExecutionDecision }
export function recordExecutionReceipt(
  flow: CaseFlow,
  input: {
    id: string
    request: FlowAction['request']
    receipt: Record<string, unknown>
    note?: string
  }
): ActionMutationResult
export function pauseFlow(
  flow: CaseFlow,
  input: { id: string; at: string; actor: string; reason: string }
): ActionMutationResult
export function resumeFlow(
  flow: CaseFlow,
  input: { id: string; at: string; actor: string; note: string }
): ActionMutationResult
export function reassessFlow(
  flow: CaseFlow,
  input: { id: string; at: string; actor: string; note: string }
): ActionMutationResult
export function closeCase(
  flow: CaseFlow,
  input: {
    id: string
    at: string
    actor: string
    signEvidenceId: string
    costAuthorizationId: string
    note: string
  }
): ActionMutationResult & { decision: { allowed: boolean; reasons: string[] } }
export function projectFlow(flow: CaseFlow, asOf: string): FlowProjection
