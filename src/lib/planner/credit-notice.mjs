// Check the signed-in customer's PAYG balances only when they request AI.
// A balance lookup is advisory. The gateway enforces the actual spending limit.
export function createCreditNotice() {
  let warned = false;
  let purchasedExplained = false;
  return async (getToken, signal) => {
    if (purchasedExplained || signal.aborted) return;
    const check = AbortSignal.any([signal, AbortSignal.timeout(3000)]);
    try {
      const token = await getToken(check);
      const response = await fetch('https://api.usagetap.com/embed/widget-data?type=usage&format=compact&metrics=payg', {
        headers: {
          Authorization: 'Bearer ' + token,
          Accept: 'application/vnd.usagetap.v1+json',
          'X-UsageTap-Embed-Origin': window.location.origin
        },
        credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: check
      });
      if (!response.ok) return;
      const payload = await response.json();
      const balances = payload?.data?.data?.balances ?? payload?.data?.balances;
      const free = balances?.allocationCreditUsd;
      const paid = balances?.purchasedCreditUsd;
      if (check.aborted || !Number.isFinite(free) || !Number.isFinite(paid) || free > 0.5) return;
      if (purchasedExplained || (warned && paid <= 0) || (free <= 0 && paid <= 0)) return;
      warned = true;
      purchasedExplained = paid > 0;
      const remaining = free > 0 ? 'You have 50¢ or less in complimentary AI credit.' : 'Your complimentary AI credit has run out.';
      const next = paid > 0
        ? (free > 0 ? 'Any amount beyond that comes from your prepaid balance.' : 'AI messages now use your prepaid balance.')
        : 'AI will pause when it runs out. You can add prepaid credit in AI usage.';
      window.alert(remaining + ' ' + next + ' There’s no automatic charge.');
    } catch {
      // Never guess a balance or interrupt coaching when usage is unavailable.
    }
  };
}
