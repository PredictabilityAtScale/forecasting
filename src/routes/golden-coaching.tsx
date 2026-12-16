import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'

const images = '/images/golden-coaching/'
const url = 'https://focusedobjective.com/golden-coaching'
const title = 'Golden Coaching for Chrome | Focused Objective'
const description =
  'Plan a dashboard, spot trade-offs in Golden Analytics and revisit your decisions in the Chrome side panel.'

export const Route = createFileRoute('/golden-coaching')({
  head: () => ({
    meta: [
      { title },
      { name: 'description', content: description },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: url },
      {
        property: 'og:image',
        content:
          'https://focusedobjective.com/images/golden-coaching/balance.png',
      },
    ],
    links: [{ rel: 'canonical', href: url }],
  }),
  component: GoldenCoaching,
})

const examples = [
  {
    name: 'Planner',
    image: 'planner.png',
    text: 'Start with a KPI such as revenue. Pair it with a measure that could change your decision, then download a brief describing the data you need.',
    alt: 'Planner pairs monthly net revenue with contribution margin.',
  },
  {
    name: 'Insights',
    image: '02-insights.png',
    text: 'Open a Golden Analytics dashboard and choose a chart or KPI. Insights uses its title to suggest questions. Check the source data before drawing conclusions.',
    alt: 'Insights asks which tickets might be missing from the resolved count.',
  },
  {
    name: 'Coaching',
    image: '03-coaching.png',
    text: 'Write down a possible explanation for a change. If more tickets are closing, could customers still be waiting for a fix? Save your reflection or ask the optional AI coach.',
    alt: 'A reviewer records a possible explanation for a rise in resolved tickets.',
    preview: true,
  },
  {
    name: 'Follow-up',
    image: '04-review.png',
    text: 'Choose Plan next steps in Coaching. Record what you will try, what you expect and when to check. Return with the same filters to compare the outcome with your expectation.',
    alt: 'A private follow-up review records a customer confirmation trial and a check for longer waits.',
    preview: true,
  },
  {
    name: 'Predictions',
    image: '05-predictions.png',
    text: 'Choose a measure, predict how it will move and explain why. Compare the result with your reasoning. Try sample predictions without a Golden Analytics account.',
    alt: 'A sample prediction of a drop in cycle time alongside the observed result.',
    preview: true,
  },
]

function Examples() {
  const [index, select] = useState(0)
  const example = examples[index]
  return (
    <section aria-labelledby="tour-title" className="my-14 sm:my-20">
      <p className="island-kicker">Inside the Chrome side panel</p>
      <h2 id="tour-title" className="display-title my-4 text-3xl sm:text-4xl">
        From a first question to a follow-up
      </h2>
      <div className="grid items-center gap-6 lg:grid-cols-[2fr_3fr] lg:gap-12">
        <div>
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Choose a feature"
          >
            {examples.map((item, i) => (
              <button
                key={item.name}
                type="button"
                aria-pressed={i === index}
                aria-controls="example"
                onClick={() => select(i)}
                className="cursor-pointer rounded-full border border-[var(--line)] px-4 py-2 text-sm font-bold hover:underline aria-pressed:bg-[#163832] aria-pressed:text-white"
              >
                {item.name}
              </button>
            ))}
          </div>
          <div id="example" aria-live="polite" className="mt-6">
            <h3 className="text-xl font-bold">
              {example.name}
              {example.preview && (
                <span className="ml-2 text-sm font-medium">Preview</span>
              )}
            </h3>
            <p className="mt-2 leading-7">{example.text}</p>
          </div>
        </div>
        <a
          href={images + example.image}
          aria-label={'Enlarge ' + example.name + ' screenshot'}
        >
          <img
            loading="lazy"
            width="1280"
            height="800"
            className="w-full rounded-2xl shadow-lg"
            src={images + example.image}
            alt={example.alt}
          />
        </a>
      </div>
    </section>
  )
}

function GoldenCoaching() {
  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 lg:px-8">
      <section className="grid items-center gap-8 rounded-3xl bg-[#163832] p-6 text-[#fffbef] sm:p-10 lg:grid-cols-[4fr_5fr] lg:gap-10">
        <div>
          <h1 className="flex items-center gap-3 text-xl font-extrabold">
            <img
              width="48"
              height="48"
              alt=""
              src={images + 'dialogue-128.png'}
            />
            Golden Coaching
          </h1>
          <p className="display-title my-6 text-4xl leading-[1.08] tracking-tight sm:text-5xl xl:text-6xl">
            Sales are up.
            <br />
            <span className="text-[#ffcf81]">What could that hide?</span>
          </p>
          <p className="text-lg leading-8 text-[#e1eee8]">
            Before you promote a best seller, check its margin, returns and
            stockouts. Golden Coaching helps you find the second measure that
            could change your decision.
          </p>
          <div className="my-6 flex flex-wrap items-center gap-5">
            <a
              href="#beta"
              className="rounded-full bg-[#ffcf81] px-5 py-3 font-extrabold text-[#163832]! hover:bg-white"
            >
              Get the Chrome beta ↓
            </a>
            <Link
              to="/dashboard-planner"
              className="font-bold text-white! underline"
            >
              Try Planner online
            </Link>
            <a href="#support" className="font-bold text-white! underline">
              Get support
            </a>
          </div>
          <p className="text-sm leading-6 text-[#d4e4de]">
            The beta requires Developer mode in desktop Chrome. You can try
            Planner online without installing anything.
          </p>
        </div>
        <figure>
          <a href={images + 'balance.png'}>
            <img
              className="w-full rounded-xl"
              width="2000"
              height="1775"
              fetchPriority="high"
              src={images + 'balance.png'}
              alt="Five sales measures pull against three suggested checks for contribution margin, returns and stockouts. Open the full diagram."
            />
          </a>
          <figcaption className="mt-3 text-center text-sm text-[#d4e4de]">
            Example dashboard ·{' '}
            <a href={images + 'balance.png'} className="text-white! underline">
              View full diagram
            </a>
          </figcaption>
        </figure>
      </section>
      <section
        id="beta"
        className="island-shell mt-10 grid scroll-mt-28 gap-7 rounded-2xl p-6 sm:p-9 lg:grid-cols-[2fr_3fr]"
      >
        <div>
          <p className="island-kicker">Desktop Chrome 123 or later</p>
          <h2 className="display-title mt-3 text-3xl">Install the beta</h2>
          <p className="my-4 leading-7">
            This is a manual installation for testers. The beta is distributed
            directly by Focused Objective, outside the Chrome Web Store.
          </p>
          <a
            href="/downloads/golden-coaching-beta-0.1.1.zip"
            download
            className="inline-block rounded-full bg-[#163832] px-5 py-3 font-bold text-white! hover:underline"
          >
            Download beta 0.1.1 (ZIP)
          </a>
        </div>
        <div>
          <ol className="list-decimal space-y-2 pl-5 leading-7">
            <li>Download and extract the ZIP into a folder you can keep.</li>
            <li>
              Enter <code>chrome://extensions</code> in Chrome’s address bar and
              turn on <strong>Developer mode</strong>.
            </li>
            <li>
              Choose <strong>Load unpacked</strong> and select the extracted
              folder containing <code>manifest.json</code>.
            </li>
            <li>
              Open Golden Coaching from the Extensions menu. Select Revenue in
              Planner to try an example.
            </li>
          </ol>
          <p className="mt-4 text-sm leading-6">
            Updates are manual. Replace the files in the same folder and select
            Reload on the extension card. Removing the extension can erase saved
            reviews. See the{' '}
            <a href="/golden-coaching-privacy.html" className="underline">
              privacy policy
            </a>{' '}
            before sharing dashboard data.
          </p>
        </div>
      </section>
      <Examples />
      <section className="island-shell rounded-2xl p-6 sm:p-9">
        <h2 className="display-title text-3xl">Try your first review</h2>
        <ol className="mt-5 grid gap-6 leading-7 md:grid-cols-3">
          <li>
            <strong>1. Choose a decision.</strong>
            <p>
              Open{' '}
              <Link className="underline" to="/dashboard-planner">
                Dashboard Planner
              </Link>{' '}
              and pick a KPI. What would you do differently if it improved?
            </p>
          </li>
          <li>
            <strong>2. Look for a trade-off.</strong>
            <p>
              Choose one other measure that might change your mind. Agree on
              what would make you pause.
            </p>
          </li>
          <li>
            <strong>3. Set a review date.</strong>
            <p>
              Write down the result you expect. At your next review, compare
              both measures and decide whether to continue.
            </p>
          </li>
        </ol>
      </section>
      <section
        id="support"
        className="mt-16 grid scroll-mt-28 gap-8 lg:grid-cols-[2fr_3fr]"
      >
        <div>
          <h2 className="display-title mb-4 text-3xl">
            Golden Coaching support
          </h2>
          <p className="mb-3 leading-7">
            Email Troy Magennis with your Chrome version, the feature you used
            and what happened. Leave out private dashboard data, passwords and
            verification codes.
          </p>
          <a
            className="font-bold underline"
            href="mailto:troy.magennis@focusedobjective.com?subject=Golden%20Coaching%20support"
          >
            troy.magennis@focusedobjective.com
          </a>
          <p className="mt-5 text-sm">
            Golden Coaching is an independent extension by Focused Objective,
            unaffiliated with Golden Analytics.
          </p>
        </div>
        <div>
          {[
            [
              'Do I need Golden Analytics?',
              'You can use Planner and try sample predictions without it. Insights, dashboard coaching and live dashboard predictions require a supported page on app.goldenanalytics.com.',
            ],
            [
              'What is free?',
              'Guided planning, local reviews and predictions use no AI credit. Optional AI coaching requires email registration through UsageTap. New accounts receive starter credit. Further credit is prepaid. Golden Analytics access is separate.',
            ],
            [
              'How do I work without AI?',
              'In the extension, open Settings → AI Usage & Registration and turn on Disable all AI. You can still use guided questions, save plans and revisit decisions.',
            ],
            [
              'What gets shared?',
              'Saved work stays in your Chrome profile. Anyone using that profile can see it. Private follow-up reviews stay out of AI requests. When you ask for AI help, UsageTap and its model provider process your input and relevant context, which can include dashboard values and selected notes. Review the first request before sending.',
            ],
            [
              'Why can’t I see my dashboard?',
              'Keep the Golden Analytics tab active, open the dashboard and select Insights. Wait for the charts to load. Exit demo mode in Predictions. To find a saved review, use the original Chrome profile, dashboard and filters.',
            ],
          ].map(([question, answer]) => (
            <details
              key={question}
              className="border-b border-[var(--line)] py-4"
            >
              <summary className="cursor-pointer font-bold">{question}</summary>
              <p className="mt-3 leading-7">{answer}</p>
            </details>
          ))}
          <a
            href="/golden-coaching-privacy.html"
            className="mt-5 inline-block font-bold underline"
          >
            Read the Golden Coaching privacy policy
          </a>
        </div>
      </section>
    </main>
  )
}
