import { RefreshCw, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useEffect, useRef, useState } from 'react'
import { origin, usageToken } from './gateway'
import type { Login } from './gateway'

export function PlannerUsage({ login }: { login: Login }) {
  const [lastHeight, setLastHeight] = useState(320)
  const [attempt, setAttempt] = useState(0)
  const refresh = () => setAttempt((value) => value + 1)
  return (
    <Dialog.Root>
      <Dialog.Trigger>AI usage</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fo-planner fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(27rem,calc(100%-2rem))] -translate-1/2 flex-col rounded-2xl border border-(--line) bg-(--foam) px-4 pb-4 shadow-2xl"
        >
          <div className="flex items-center gap-1 py-2">
            <Dialog.Title className="mr-auto text-lg font-bold">
              AI usage
            </Dialog.Title>
            <button
              aria-label="Refresh usage"
              title="Refresh usage"
              className="size-10 justify-center rounded-full hover:bg-(--surface)"
              onClick={refresh}
            >
              <RefreshCw size={16} />
            </button>
            <Dialog.Close
              aria-label="Close AI usage"
              className="size-10 justify-center rounded-full hover:bg-(--surface)"
            >
              <X size={20} />
            </Dialog.Close>
          </div>
          <UsageWidget
            key={attempt}
            login={login}
            refresh={refresh}
            lastHeight={lastHeight}
            onHeight={setLastHeight}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function widgetUrl() {
  const root = document.documentElement
  const dark = root.classList.contains('dark')
  const palette = getComputedStyle(root)
  const params = new URLSearchParams({
    session_bootstrap: '1',
    type: 'usage',
    format: 'compact',
    theme: dark ? 'dark' : 'light',
    'currency-decimal-places': '4',
    'payg-layout': 'plain',
    showRefreshButton: 'false',
    'primary-color': palette
      .getPropertyValue(dark ? '--lagoon-deep' : '--palm')
      .trim(),
    background: palette.getPropertyValue('--foam').trim(),
    'border-color': palette.getPropertyValue('--bg-base').trim(),
  })
  return origin + '/embed-api/render?' + params.toString()
}

function UsageWidget({
  login,
  refresh,
  lastHeight,
  onHeight,
}: {
  lastHeight: number
  onHeight: (height: number) => void
  login: Login
  refresh: () => void
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    const iframe = frame.current!
    const controller = new AbortController()
    const { signal } = controller
    let requested = false
    function fail() {
      if (signal.aborted) return
      controller.abort()
      setError('Could not load AI usage. Try again or sign in again.')
    }
    const timeout = window.setTimeout(fail, 20000)
    function receive(event: MessageEvent) {
      const source = iframe.contentWindow
      if (
        signal.aborted ||
        !source ||
        event.source !== source ||
        event.origin !== origin
      )
        return
      const type = event.data?.type
      if (type === 'usagetap:widget-ready' && !requested) {
        requested = true
        void usageToken(login, signal)
          .then((token) => {
            if (!signal.aborted)
              source.postMessage({ type: 'usagetap:session', token }, origin)
          })
          .catch(fail)
      } else if (type === 'usagetap:widget-error') {
        fail()
      } else if (
        type === 'usagetap:widget-size' &&
        Number.isFinite(event.data.height) &&
        event.data.height > 0
      ) {
        window.clearTimeout(timeout)
        const measured = Math.min(Math.ceil(event.data.height), 8000)
        onHeight(measured)
        setHeight(measured)
      }
    }
    window.addEventListener('message', receive)
    iframe.src = widgetUrl()
    return () => {
      controller.abort()
      window.clearTimeout(timeout)
      window.removeEventListener('message', receive)
    }
  }, [login, onHeight])

  return (
    <div className="overflow-y-auto rounded-xl">
      {error ? (
        <>
          <p role="alert">{error}</p>
          <button onClick={refresh}>Retry</button>
        </>
      ) : (
        <>
          {!height && (
            <p
              role="status"
              className="grid place-items-center rounded-xl border border-(--line) text-sm"
              style={{ height: lastHeight }}
            >
              Loading AI usage…
            </p>
          )}
          <iframe
            ref={frame}
            title="UsageTap AI usage"
            referrerPolicy="no-referrer"
            className="block w-full border-0"
            height={height}
          />
        </>
      )}
    </div>
  )
}
