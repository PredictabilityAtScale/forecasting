import type { Plan, Turn } from './engine.mjs'
export function showBalance(
  root: HTMLElement,
  plan: Plan,
  discuss?: (text: string) => void,
  turns?: Turn[],
  sketch?: boolean | 'preview',
): void
