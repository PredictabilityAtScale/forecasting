import { Link } from '@tanstack/react-router'

export function LiveWorkshopPricing() {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="whitespace-nowrap text-lg font-semibold text-[var(--sea-ink)]">
          $0 self-paced
        </span>
        <Link
          to="/book"
          className="whitespace-nowrap py-1 text-sm font-semibold text-[var(--lagoon-deep)] underline underline-offset-2"
        >
          Contact for live pricing
        </Link>
      </div>
      <p className="mb-0 mt-1 text-xs leading-relaxed text-[var(--sea-ink-soft)]">
        Live on Zoom or in person. Rates vary by format and group size.
      </p>
    </div>
  )
}

export function WorkshopQuote() {
  return (
    <>
      <p className="mt-4 text-sm leading-relaxed text-[var(--sea-ink)]">
        <strong>Live on Zoom or in person.</strong> Pricing depends on format
        and group size.
      </p>
      <Link
        to="/book"
        className="mt-3 self-start rounded-full border border-[rgba(50,143,151,0.3)] bg-[rgba(79,184,178,0.14)] px-5 py-2 text-sm font-semibold text-[var(--lagoon-deep)] no-underline hover:bg-[rgba(79,184,178,0.24)]"
      >
        Contact Troy for a quote
      </Link>
    </>
  )
}
