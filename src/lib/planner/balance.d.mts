import type { Plan, Takeaway, Turn } from './engine.mjs'
export function discussionDraft(item: Takeaway): string
export function showBalance(
  root: HTMLElement,
  plan: Plan,
  discuss?: (text: string) => void,
  turns?: Turn[],
  sketch?: boolean | 'preview',
): void
export function linkTrapCards(
  root: HTMLElement,
  list: HTMLDetailsElement,
  cards: ArrayLike<HTMLDetailsElement>,
): (card: HTMLDetailsElement) => void
