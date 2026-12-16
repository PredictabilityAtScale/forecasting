Welcome to your new TanStack Start app! 

## Dashboard Planner

Open `/dashboard-planner` from Metric Tools. Choose a common KPI, expand **More examples by industry**, or enter a custom metric. Choosing an example in AI mode fills an editable draft. Signing in leaves it unsent. Use **Send to AI** or press Enter while signed in to send it. New accounts get a starting allowance for planning and coaching. Guided questions work locally without login or credit.

Choose **Start from dashboard titles** to review measures you already have. Paste one title per line, optionally starting a line with `KPI:` or `Chart:`. Leave out values and sensitive data. **Show measures and traps** builds a local plan from the first KPI or, if none is marked, the first chart. Use **Focus on** to try a different title before answering. The planner reads no external dashboards. The initial suggestions are questions to investigate. Only explicit AI submissions send the working plan, including titles, to the coach.

The line key distinguishes titles on your dashboard from suggestions. Selecting a measure in either diagram updates its counterpart when visible. The first possible trap includes a concrete check. **Discuss in chat** and **Explore traps and countermeasures** fill editable drafts. **Copy prompt** copies a request for a chart or comparison using the focus and selected takeaway. It never sends a message or modifies a dashboard.

**Dismiss** hides a trap in the diagram, cards and exports for that plan. **Archived traps → Restore** brings it back. The conversation and AI context keep the original trap. **Download plan** saves the visible Markdown plan directly from chat.

Look for **New reply** in the conversation. The coach helps identify what else to measure and why it might change the decision. If the coach needs clarification before proposing a countermeasure, a local diagram illustrates a possible trade-off for your typed topic or starter. This example stays out of AI requests and plan exports. Tracking details belong in the **Data brief** unless you ask for implementation help. At 720px and wider, a preview sits beside chat. **View plan** opens the overview, measures, data brief and full plan. **Back to chat** preserves your unsent reply. The full diagram and grouped takeaways appear below. **Save and start new** keeps the current conversation in this browser and **Saved plans** reopens it. Plan and data brief downloads are Markdown. The consultation link opens the booking form without passing conversation data.

Open **Preview AI request & shortcuts → Planner errors** for the ten latest reply issues in the current tab, or filter the browser console for `[Planner]`. Diagnostics include a request ID, elapsed time, HTTP status, finish reason and output token count when available. They omit private content and credentials.

The planner waits up to 15 seconds for account access and up to two minutes for a streamed reply. **Connected · Waiting…** means the stream is open. **Receiving reply…** shows the number of reply bytes received, excluding keepalives. The planner checks the complete reply before updating the plan. Complete plain-text replies can continue the chat with the plan unchanged. Interrupted or invalid replies keep your draft and are never retried automatically. If the connection drops after sending, check **AI usage** before sending again. The provider may have completed the request.

The plan keeps distinct earlier measures and their reasons. When you refine a definition, the diagram shows the current version. The full plan and Markdown export group superseded titles under the definition that replaced them. You can tell the coach which earlier ideas describe the same outcome. Ask the coach to retire obsolete ideas by name. The preview shows up to three items per side. The full diagram shows every active measure and countermeasure, and lists traps under **What could fool us?**

Choose **Copy image** on the full diagram to copy a PNG with the selected explanation and trap questions. Expand a trap first to include its check. The image is generated locally and excludes the conversation. If the browser blocks clipboard access, Planner downloads the PNG.

**Overview** opens with a sketch of the current measures and countermeasures. Before a pair is available, the labeled example stays separate from your plan. Select a label to explore a coaching question. The rings illustrate how much give might be acceptable. They do not show observed values. Open **What could fool us?** questions to see how to check each trap.

Use **Measures** to compare hypothetical trends and read definitions, **Data brief** to plan the evidence, and **Full plan** to review the written draft. Press Enter to submit, or Ctrl+Enter or Shift+Enter for a new line.

Planner defaults to the Golden Coaching extension’s public UsageTap signup ID. In the same organization, preserve the Chrome extension origin and add `https://focusedobjective.com` and `https://www.focusedobjective.com` as separate allowed origins. UsageTap accepts semicolon-separated entries. Keep gateway access enabled and confirm the intended markup in UsageTap. Each origin signs in separately. The site checks availability on sign-in and keeps guided questions available when signup is unavailable.

Set `VITE_PLANNER_USAGETAP_ORG_ID` only to override the public organization ID. Set it to an empty string for a guided-only build. Never put a secret or API key in this variable. Rebuild after changing it.

After signing in, open **AI usage** in the planner header to see UsageTap’s compact usage popup. Choose **Refresh usage** to check the balance after a coaching reply. Opening or refreshing the popup requests a separate short-lived widget session through `renew_embed`. Neither action sends a coaching message.

With the ID configured, AI is the default. The hosted iframe handles sign-in. By default the login lasts only on the current page. Choose **Remember me for 7 days** on a trusted device to keep the login in a secure, host-only HttpOnly cookie until its original expiry. The site exchanges it for short-lived credentials on the server. Only a session identifier and expiry are saved alongside other browser data. Sign out clears access on this site and keeps saved plans. The extension and website sign in separately.

The planner sends the current plan, prompt, answer and up to four recent AI exchanges on explicit submission. Confirm attribution and charges with a test account before launch. Tests use mocked responses.

The standalone planning engine in `src/lib/planner/engine.mjs` is a local port. It has no runtime dependency on the extension. Keep coaching changes aligned with Golden Insights. With Node 22.18 or later, edit the PromptOpsKit source in `prompts/planner.md` and run `npm run build:planner` to regenerate the offline request template. Keep it with the source. Run `node --experimental-strip-types scripts/check-planner-parity.mjs <path-to-golden-insights>` to compare the AI prompt, model settings and strict response schema and run the extension’s planner scenarios against the web engine. Run `npm test` for the website login and conversation flow.

# Getting Started

To run this application:

```bash
npm install
npm run dev
```

## Zoom booking permissions

The booking integration uses a Zoom Server-to-Server OAuth app configured with
`ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID`, and `ZOOM_CLIENT_SECRET`. In Zoom App
Marketplace, open that app's Scopes page and add the permissions used by booking:

- Create a meeting: `meeting:write:meeting:admin`
- Update a meeting (reschedule): `meeting:update:meeting:admin`
- Delete a meeting (cancel): `meeting:delete:meeting:admin`

Save the scope changes and ensure the app is active. The server requests a new
access token for each operation, so retry after saving; no credential change is
needed when updating scopes on the same app. Zoom error 4711 means the token is
missing a required scope. See [Zoom's scope reference](https://developers.zoom.us/docs/internal-apps/oauth-scopes-granular/).

Rescheduling updates Zoom before sending updated Google Calendar invites. A Zoom
failure leaves the calendar invite untouched. If Google fails after Zoom succeeds,
the error reports the partial update. For failures from older deployments that
updated Google first, check both meeting times and correct any mismatch.

# Building For Production

To build this application for production:

```bash
npm run build
```

## Testing

This project uses [Vitest](https://vitest.dev/) for testing. You can run the tests with:

```bash
npm run test
```

## Styling

This project uses [Tailwind CSS](https://tailwindcss.com/) for styling.

### Removing Tailwind CSS

If you prefer not to use Tailwind CSS:

1. Remove the demo pages in `src/routes/demo/`
2. Replace the Tailwind import in `src/styles.css` with your own styles
3. Remove `tailwindcss()` from the plugins array in `vite.config.ts`
4. Uninstall the packages: `npm install @tailwindcss/vite tailwindcss -D`

## Linting & Formatting


This project uses [eslint](https://eslint.org/) and [prettier](https://prettier.io/) for linting and formatting. Eslint is configured using [tanstack/eslint-config](https://tanstack.com/config/latest/docs/eslint). The following scripts are available:

```bash
npm run lint
npm run format
npm run check
```


## Setting up Convex

- Set the `VITE_CONVEX_URL` and `CONVEX_DEPLOYMENT` environment variables in your `.env.local`. (Or run `npx -y convex init` to set them automatically.)
- Run `npx -y convex dev` to start the Convex server.


## Shadcn

Add components using the latest version of [Shadcn](https://ui.shadcn.com/).

```bash
pnpm dlx shadcn@latest add button
```



## Routing

This project uses [TanStack Router](https://tanstack.com/router) with file-based routing. Routes are managed as files in `src/routes`.

### Adding A Route

To add a new route to your application just add a new file in the `./src/routes` directory.

TanStack will automatically generate the content of the route file for you.

Now that you have two routes you can use a `Link` component to navigate between them.

### Adding Links

To use SPA (Single Page Application) navigation you will need to import the `Link` component from `@tanstack/react-router`.

```tsx
import { Link } from "@tanstack/react-router";
```

Then anywhere in your JSX you can use it like so:

```tsx
<Link to="/about">About</Link>
```

This will create a link that will navigate to the `/about` route.

More information on the `Link` component can be found in the [Link documentation](https://tanstack.com/router/v1/docs/framework/react/api/router/linkComponent).

### Using A Layout

In the File Based Routing setup the layout is located in `src/routes/__root.tsx`. Anything you add to the root route will appear in all the routes. The route content will appear in the JSX where you render `{children}` in the `shellComponent`.

Here is an example layout that includes a header:

```tsx
import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'My App' },
    ],
  }),
  shellComponent: ({ children }) => (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <header>
          <nav>
            <Link to="/">Home</Link>
            <Link to="/about">About</Link>
          </nav>
        </header>
        {children}
        <Scripts />
      </body>
    </html>
  ),
})
```

More information on layouts can be found in the [Layouts documentation](https://tanstack.com/router/latest/docs/framework/react/guide/routing-concepts#layouts).

## Server Functions

TanStack Start provides server functions that allow you to write server-side code that seamlessly integrates with your client components.

```tsx
import { createServerFn } from '@tanstack/react-start'

const getServerTime = createServerFn({
  method: 'GET',
}).handler(async () => {
  return new Date().toISOString()
})

// Use in a component
function MyComponent() {
  const [time, setTime] = useState('')
  
  useEffect(() => {
    getServerTime().then(setTime)
  }, [])
  
  return <div>Server time: {time}</div>
}
```

## API Routes

You can create API routes by using the `server` property in your route definitions:

```tsx
import { createFileRoute } from '@tanstack/react-router'
import { json } from '@tanstack/react-start'

export const Route = createFileRoute('/api/hello')({
  server: {
    handlers: {
      GET: () => json({ message: 'Hello, World!' }),
    },
  },
})
```

## Data Fetching

There are multiple ways to fetch data in your application. You can use TanStack Query to fetch data from a server. But you can also use the `loader` functionality built into TanStack Router to load the data for a route before it's rendered.

For example:

```tsx
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/people')({
  loader: async () => {
    const response = await fetch('https://swapi.dev/api/people')
    return response.json()
  },
  component: PeopleComponent,
})

function PeopleComponent() {
  const data = Route.useLoaderData()
  return (
    <ul>
      {data.results.map((person) => (
        <li key={person.name}>{person.name}</li>
      ))}
    </ul>
  )
}
```

Loaders simplify your data fetching logic dramatically. Check out more information in the [Loader documentation](https://tanstack.com/router/latest/docs/framework/react/guide/data-loading#loader-parameters).

# Demo files

Files prefixed with `demo` can be safely deleted. They are there to provide a starting point for you to play around with the features you've installed.

# Learn More

You can learn more about all of the offerings from TanStack in the [TanStack documentation](https://tanstack.com).

For TanStack Start specific documentation, visit [TanStack Start](https://tanstack.com/start).
