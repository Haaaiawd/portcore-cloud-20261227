import type {ComponentType} from 'react'
import {
  Anchor,
  Check,
  CircleAlert,
  FileText,
  GitBranch,
  MessageSquareText,
  PackageCheck,
  ReceiptText,
  Ship,
  Truck,
  Container,
} from 'lucide-react'

export type IconComponent = ComponentType<{className?:string;strokeWidth?:number|string}>
export const receiptIcons:Record<string,IconComponent> = {
  BOOKED:FileText,
  PICKED:Truck,
  GATED:Container,
  LOADED:Ship,
  MISSED:CircleAlert,
  DELIVERED:Check,
  REPLY:MessageSquareText,
  CONNECT_PLAN:GitBranch,
  CONNECT:GitBranch,
  ARRIVED:Anchor,
  AVAILABLE:PackageCheck,
  SIGN:ReceiptText,
}

export function iconFor(kind:string){
  return receiptIcons[kind]??FileText
}

export function fmtDayTime(s:string){
  return s.slice(5,10).replace('-','/')+' '+s.slice(11,16)
}
