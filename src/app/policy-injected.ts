import type {PolicyPack} from './controller.ts'

declare const __PORTCORE_POLICY_PACK__:unknown

export const injectedPolicyPack:PolicyPack = typeof __PORTCORE_POLICY_PACK__ === 'undefined'
  ? null
  : __PORTCORE_POLICY_PACK__ as PolicyPack
