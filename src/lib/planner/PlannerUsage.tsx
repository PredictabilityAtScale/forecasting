import { useEffect, useRef, useState } from 'react'
import { origin, usageToken } from './gateway'
import type { Login } from './gateway'

export function PlannerUsage({ login }: { login: Login }) {
  const [open, setOpen] = useState(false)
  const [attempt, setAttempt] = useState(0)
  return (
    <>
      <button
        aria-expanded={open}
        aria-controls="planner-usage"
        onClick={() => setOpen(!open)}
      >
        {open ? 'Hide AI usage' : 'AI usage'}
      </button>
      {open && (
        <section
          id="planner-usage"
          aria-label="AI usage"
          className="order-last min-w-0 basis-full"
        >
          <UsageWidget
            key={attempt}
            login={login}
            refresh={() => setAttempt(attempt + 1)}
          />
        </section>
      )}
    </>
  )
}

function UsageWidget({
  login,
  refresh,
}: {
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
        setHeight(Math.min(event.data.height + 16, 800))
      }
    }
    window.addEventListener('message', receive)
    iframe.src =
      origin +
      '/embed-api/render?session_bootstrap=1&type=usage&format=detailed'
    return () => {
      controller.abort()
      window.clearTimeout(timeout)
      window.removeEventListener('message', receive)
    }
  }, [login])

  return (
    <div className="ml-auto max-w-xl">
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <>
          {!height && <p role="status">Loading AI usage…</p>}
          <iframe
            ref={frame}
            title="UsageTap AI usage"
            referrerPolicy="no-referrer"
            className="w-full border-0"
            height={height}
          />
        </>
      )}
      {(error || height > 0) && (
        <button onClick={refresh}>{error ? 'Retry' : 'Refresh usage'}</button>
      )}
    </div>
  )
}
