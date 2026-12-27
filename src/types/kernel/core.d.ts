export interface ManualEvidenceQuery {
  boxId: string | null
  index: number
  answer: boolean
}

export interface KernelReceipt {
  caseId: string
  source: string
  eventId: string
  kind: string
  occurredAt: string
  receivedAt: string
  boxId?: string | null
  billId?: string
  payload: Record<string, unknown>
}

export function manualEvidenceKeyForAnswer(
  records: readonly KernelReceipt[],
  input: ManualEvidenceQuery
): string
