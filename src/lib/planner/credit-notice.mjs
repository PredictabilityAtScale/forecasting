// Check the signed-in customer's PAYG balances only when they request AI.
// A balance lookup is advisory. The gateway enforces the actual spending limit.
export function createCreditNotice(destination = 'Settings → AI Usage & Registration') {
  let warned = false;
  return async (getToken, signal) => {
    if (signal.aborted) return;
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
      // Signup grants and top-ups can both appear in purchased credit.
      const { remainingCreditUsd, allocationCreditUsd, purchasedCreditUsd } = balances ?? {};
      const total = remainingCreditUsd ?? (
        Number.isFinite(allocationCreditUsd) && Number.isFinite(purchasedCreditUsd)
          ? allocationCreditUsd + purchasedCreditUsd : undefined
      );
      if (check.aborted || !Number.isFinite(total)) return;
      if (total > 0.5) {
        warned = false;
        return;
      }
      if (warned || total <= 0) return;
      warned = true;
      window.alert('You have 50¢ or less in total AI credit. AI will pause when it runs out. You can add credit in ' + destination + '. There’s no automatic charge.');
    } catch {
      // Never guess a balance or interrupt coaching when usage is unavailable.
    }
  };
}
