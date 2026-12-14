export const commonMetrics = [
  {
    id: 'revenue',
    domain: 'Finance',
    prompt: 'Revenue',
    measure: 'Monthly net revenue',
    why: 'Compare sales with margin to see whether growth leaves more money to run the business.',
    counter: 'Contribution margin',
    cost: 'Discounts or higher delivery costs can leave less of each sale to cover overhead.',
    trap: 'A shift in product mix',
    risk: 'A few large orders can mask weaker sales elsewhere.',
    check:
      'Compare net revenue and margin by product and segment, then exclude the largest orders.',
    question: 'Would we keep the offer if sales rose but margin fell?',
    inputs:
      'One row per order line with order ID, date, product, segment, sales amount, discounts, refunds and direct costs.',
  },
  {
    id: 'new-signups',
    domain: 'Acquisition',
    prompt: 'New signups',
    measure: 'New accounts per week',
    why: 'Compare signups with activation to see which channels bring in people who get value.',
    counter: 'First-week activation rate',
    cost: 'An easier signup can attract people who never get a useful result.',
    trap: 'Incomplete follow-up',
    risk: 'Recent signups have had less time to activate.',
    check:
      'Allow seven days for every account. Compare the share completing a useful task by channel.',
    question: 'Which channel brings in people who go on to use the product?',
    inputs:
      'One row per account with signup date, acquisition channel and date of the first useful task, if any.',
  },
  {
    id: 'page-views',
    domain: 'Website',
    prompt: 'Page views',
    measure: 'Page views per week',
    why: 'Check whether visitors finish their task. Extra views could mean they are searching for a way through.',
    counter: 'Task completion rate',
    cost: 'People may load more pages because they cannot find what they need.',
    trap: 'Repeat visits to the same page',
    risk: 'Repeated reloads can look like growing interest.',
    check:
      'Compare unique sessions and completion rates before and after excluding reloads.',
    question:
      'Would fewer views be better if more visitors finished their task?',
    inputs:
      'One row per eligible session with date, entry page, page count, reload count, intended task and completion status.',
  },
  {
    id: 'followers',
    domain: 'Social media',
    prompt: 'Followers',
    measure: 'Total followers at month end',
    why: 'Look at who leaves as well as who joins before repeating a campaign.',
    counter: 'Unfollows per month',
    cost: 'A campaign can grow the audience while driving existing followers away.',
    trap: 'A one-off promotion',
    risk: 'A prize can draw followers who leave when the promotion ends.',
    check:
      'Compare follows and unfollows during the campaign and the following month with a typical month.',
    question:
      'Would we run the campaign again if the gains disappeared a month later?',
    inputs:
      'One row per account and month with platform, starting followers, follows, unfollows and closing count.',
  },
  {
    id: 'app-downloads',
    domain: 'Mobile',
    prompt: 'App downloads',
    measure: 'First-time downloads per week',
    why: 'Compare downloads with return visits to see whether a promotion attracts lasting interest.',
    counter: 'Week-two retention rate',
    cost: 'A promotion may drive installs without sustained use.',
    trap: 'Only counting people who opened the app',
    risk: 'People who never launched it may be missing from usage logs.',
    check:
      'Reconcile store downloads with first launches and compare groups with a full two weeks of follow-up.',
    question: 'How many new users came back after the first week?',
    inputs:
      'One row per first download with date, platform, campaign, first launch date if any and use on days 8–14.',
  },
  {
    id: 'active-users',
    domain: 'Engagement',
    prompt: 'Active users',
    measure: 'Monthly active users',
    why: 'Check opt-outs alongside activity to see whether reminders are wearing people out.',
    counter: 'Notification opt-out rate',
    cost: 'Reminders may prompt short visits while making people less willing to hear from you.',
    trap: 'Counting automatic events',
    risk: 'Background refreshes can look like user activity.',
    check:
      'Exclude automated events and compare completed tasks and opt-outs among similar users.',
    question: 'Did reminders help people finish something useful?',
    inputs:
      'One row per eligible user and month with anonymous ID, completed tasks, reminder exposure and opt-out date if any.',
  },
]

export const domainMetrics = [
  {
    id: 'reviews',
    domain: 'Software delivery',
    prompt: 'Seven-day PR merge rate',
    measure: 'Share of PRs merged within seven days',
    why: 'Start at first readiness. Count every PR with seven days of follow-up, including open, late and unmerged cases.',
    counter: 'Age and reason at closure without merging',
    cost: 'A duplicate resolved in ten minutes and a contribution abandoned after a month need different responses.',
    trap: 'A different mix of work',
    risk: 'More small changes can lift the overall rate while both small and large changes slow down.',
    check:
      'Compare rates and counts by size at first readiness. Inspect old open PRs and verify why others closed.',
    question: 'Would we keep the rotation if neither size group improved?',
    inputs:
      'One row per PR with repository, PR number, size at first readiness, ready date, merge date, closure date and reason. Keep open PRs.',
  },
  {
    id: 'story-points',
    domain: 'Agile development',
    prompt: 'Story points completed per sprint',
    measure: 'Total story points on stories finished each sprint',
    why: 'Use one team’s estimates at sprint start and count each story only when it meets the definition of done.',
    counter: 'Share of finished stories reopened within 14 days',
    cost: 'Rushing stories through review can move unfinished work into the next sprint.',
    trap: 'Changing the point scale',
    risk: 'The same work earns more points if the team raises its estimates.',
    check:
      'Compare estimates for similar stories across sprints and inspect reopened work after 14 days.',
    question: 'Did the team finish more work or assign more points to it?',
    inputs:
      'One row per story with team, sprint, story ID, initial points, completion date and reopen dates.',
  },
  {
    id: 'throughput',
    domain: 'Agile development',
    prompt: 'Weekly team throughput',
    measure: 'Number of work items finished per week',
    why: 'Count each item once when it first meets the team’s definition of done.',
    counter: 'Age of the oldest unfinished work item',
    cost: 'Finishing quick tasks first can leave harder requests waiting.',
    trap: 'Counting smaller pieces',
    risk: 'Splitting stories into more tickets can raise throughput without delivering more features.',
    check:
      'Group tickets by parent request and compare the number of fully delivered requests each week.',
    question: 'Are more requests reaching customers each week?',
    inputs:
      'One row per work item with item ID, parent request ID, team, start date and completion date. Include unfinished items.',
  },
  {
    id: 'support',
    domain: 'Help desk',
    prompt: 'Median ticket resolution time',
    measure: 'Median time from first contact to resolution',
    why: 'Start when the customer asks for help. Show the age of unresolved cases alongside resolved times.',
    counter: 'Same-problem contact within seven days',
    cost: 'A customer can open a new ticket when the first answer fails.',
    trap: 'A new ticket hides a repeat visit',
    risk: 'Counting only reopens misses customers who switch channels.',
    check:
      'Match the customer and problem across channels. Review uncertain matches and allow seven days after resolution.',
    question: 'Could the customer get back to work after the first answer?',
    inputs:
      'One row per contact with case ID, pseudonymous customer ID, problem category, channel, contact time and resolution time.',
  },
  {
    id: 'issues',
    domain: 'Issue tracking',
    prompt: 'Median issue cycle time',
    measure: 'Median time from work start to completion',
    why: 'Shows whether started work finishes sooner. Requesters also experience the wait before work starts.',
    counter: 'Age of unstarted requests',
    cost: 'Starting fewer difficult issues can improve cycle time while customers wait longer.',
    trap: 'Moving the start line',
    risk: 'A new definition of started can shorten measured work without changing delivery.',
    check:
      'Compare request-to-start and request-to-completion by priority. Include a weekly snapshot of unstarted issues.',
    question: 'Did the work finish sooner from the requester’s point of view?',
    inputs:
      'One row per issue with ID, priority, request date, first start, completion and cancellation. Retain status history for past queues.',
  },
  {
    id: 'sales',
    domain: 'Sales',
    prompt: 'Sales win rate',
    measure: 'Wins per qualified opportunity',
    why: 'Follow the original qualified group for a common sales window so lost opportunities stay visible.',
    counter: 'Contribution per qualified opportunity',
    cost: 'More deals can leave less money to cover overhead after discounts and direct costs.',
    trap: 'Counting only the deals we won',
    risk: 'Large customers may receive discounts and have higher win rates regardless of the offer.',
    check:
      'Compare similar segments and deal sizes. Divide net revenue less direct costs by all eligible opportunities, including losses.',
    question:
      'Would we extend the discount if win rate rose and contribution fell?',
    inputs:
      'One row per qualified opportunity with ID, qualification date, segment, quoted value, discount offered, outcome, net revenue and direct cost.',
  },
  {
    id: 'saas',
    domain: 'SaaS onboarding',
    prompt: 'First-week SaaS activation rate',
    measure: 'Share of new accounts completing a useful task in week one',
    why: 'Define a task that produces a customer result before changing onboarding.',
    counter: 'Share of the same signup group repeating the task in week four',
    cost: 'Completing a guided demo can look like adoption even when users never return.',
    trap: 'A guided click counts as success',
    risk: 'Automatically generated examples can inflate activation without producing customer value.',
    check:
      'Exclude demo events. Compare signup groups with four weeks of follow-up by acquisition channel.',
    question: 'Did more accounts use the product again on their own?',
    inputs:
      'One row per signup with account ID, date and channel. Link task events by account ID with timestamp, task type and demo flag.',
  },
  {
    id: 'training',
    domain: 'Training',
    prompt: 'Training application rate',
    measure: 'Share of invited learners reporting a decision they changed',
    why: 'Ask for a concrete example after learners have had time to apply the lesson.',
    counter: 'Share of invited learners who did not respond',
    cost: 'The people most excited about a course may be the most likely to reply.',
    trap: 'Mistaking feedback for impact',
    risk: 'A positive course rating says little about what someone did differently.',
    check:
      'Invite a sample that includes people who stopped early. Review examples and report missing responses separately.',
    question:
      'Which decision changed, and what did the learner do differently?',
    inputs:
      'One row per learner invited to follow up with anonymous ID, lesson, invitation date, response date and whether the response described a changed decision.',
  },
]

export const starters = [...domainMetrics, ...commonMetrics]

export function starterFor(id: string | null) {
  return starters.find((item) => item.id === id)
}
