export function createCreditNotice(): (
  getToken: (signal: AbortSignal) => Promise<string>,
  signal: AbortSignal,
) => Promise<void>
