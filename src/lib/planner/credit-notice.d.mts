export function createCreditNotice(destination?: string): (
  getToken: (signal: AbortSignal) => Promise<string>,
  signal: AbortSignal,
) => Promise<void>
