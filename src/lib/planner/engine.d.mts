export type Takeaway = {
  kind: 'trap' | 'measure' | 'counter'
  name: string
  why: string
  check: string
  question: string
}
export type Plan = {
  superseded?: Array<{ from: string; to: string }>
  clarify?: boolean
  outcome?: string
  topic?: string
  decision?: string
  measure?: string
  why?: string
  counter?: string
  cost?: string
  takeaways?: Takeaway[]
  dataBrief?: unknown[]
  goal?: string
  goalIdea?: string
  check?: string
  preparation?: string
}
export type DashboardLabel = { name: string; sources: string[] }
export type Turn = {
  ai: boolean
  seed?: boolean
  labels?: DashboardLabel[]
  archivedTraps?: string[]
  textOnly?: boolean
  replacements?: Array<{ from: string; to: string }>
  retired?: string[]
  field?: string
  followUp?: string
  question: string
  answer: string
  reply?: string
  nextQuestion?: string
  plan: Plan
}
export const plannerInstructions: string
export function workingPlan(turns: Turn[]): Plan
export function plannerContext(
  turns: Turn[],
  prompt: string,
  message: string,
): string
export class PlannerReplyError extends Error {}
export function aiTurn(text: string, context: string, finish?: string): Turn
export function answerPlan(plan: Plan, field: string, answer: string): Plan
export function nextField(plan: Plan): string | undefined
export function question(plan: Plan, field?: string): string
export function briefEntries(plan: Plan): Array<[string, string]>
export function planEntries(
  plan: Plan,
): Array<[string, string | Takeaway[] | undefined]>
export function planMarkdown(plan: Plan, openQuestion?: string): string
export function briefMarkdown(plan: Plan): string
