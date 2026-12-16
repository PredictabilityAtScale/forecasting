import type { DashboardLabel, Takeaway, Turn } from './engine.mjs'

export function parseTitles(text: string): DashboardLabel[]
export function insightSeed(
  labels: DashboardLabel[],
  focus?: DashboardLabel,
): Turn
export function trapKey(item: Takeaway): string
export function onDashboard(name: string, labels?: DashboardLabel[]): boolean
export function chartPrompt(
  measure: string,
  item: Takeaway,
  labels?: DashboardLabel[],
): string
