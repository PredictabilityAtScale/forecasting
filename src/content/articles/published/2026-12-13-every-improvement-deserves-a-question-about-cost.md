---
title: "Every improvement deserves a question about cost"
summary: "A team hits its target. Before you ask how to repeat the result, ask who might have paid for it."
publishedAt: "2026-12-13"
type: "article"
status: "published"
---

Two pull requests close without merging. A maintainer spots a duplicate in ten minutes, thanks the contributor and links to the work already underway. The other contributor waits thirty days, asks twice for feedback and gives up.

The dashboard records the same outcome twice. If the goal is to reduce the number of open requests, both closures help. Which experience would you like to repeat?

That question changes what we need to collect. A closed date tells us when the wait ended. To understand the cost we also need to know when the work was ready, what happened during the wait and why the contributor stopped. Even a thirty-day wait, on its own, tells us very little about intent.

## Put the word “without” in the goal

> Can we improve ___ for ___ by ___ without making ___ worse for ___? When will we know?

The words after “without” describe a promise. A countermeasure gives the team a way to check whether it kept that promise. Start with a consequence serious enough to change your decision. Who would notice it first? What could they show you?

For a team trying a daily reviewer rotation, the question might be “Can we merge more pull requests within seven days without leaving contributors with difficult changes waiting so long that they give up?”

## Would you keep the rotation?

Try this with your team. The numbers are illustrative. Before the experiment, 26 of 40 pull requests merged within seven days. During the trial, 32 of 40 did. The rate rose from 65% to 80%. Write down whether you would expand the rotation, modify it, stop it or wait.

Now look at the size of the work.

- Small changes went from 16 of 16 on time to 30 of 32. That’s a drop from 100% to about 94%.
- Large changes went from 10 of 24 on time to 2 of 8. That’s a drop from about 42% to 25%.

Both groups got worse on this measure. The overall result improved because small changes made up twice as much of the work, rising from 40% to 80%. With only eight large requests in the trial, there’s considerable uncertainty about how well the next group will do.

Who changed their vote? What would you check before asking more reviewers to join the rotation?

Start the clock at the first request for review. Give every request seven days of follow-up. Keep late, closed and still-open requests in the denominator once their seven days have elapsed. Compare similar work across periods and check whether anyone changed the definition of “ready.”

Then open a few cases. If a contributor got feedback the first morning but waited four days after asking for another review, assigning more people to first reviews may do little for them. Measure the second wait separately. Ask what would happen if the reviewer on duty checked returning work first.

[Try the software delivery example in Dashboard Planner](/dashboard-planner?example=reviews)

## Five more decisions to try

Use these examples as conversation starters. Ask the group for a decision before revealing the cost.

## Help desk

A password reset ticket closes quickly. The customer still can’t sign in and tries chat instead. The original ticket is never reopened. Can we resolve cases faster without asking customers to explain the same problem twice?

Compare resolution time with repeat contacts about the same problem within seven days. Match a small sample across channels and check whether the customer actually regained access. If repeat contacts cluster around one reset instruction, try rewriting it before adding staff.

[Try the help desk example](/dashboard-planner?example=support)

## Issue tracking

Cycle time falls after a team tightens its rules for starting work. A requester says delivery feels slower. Both observations can be true. How much time moved into the queue before anyone started?

Keep the request date as well as the start and finish dates. Look at the age of unstarted issues by priority. If older requests are accumulating, revisit the intake rule before celebrating a shorter cycle time.

[Try the issue tracking example](/dashboard-planner?example=issues)

## Sales

A discount wins more deals. Would you extend it to every salesperson? First ask how much each qualified opportunity contributes after discounts and direct costs.

Keep the original list of qualified opportunities, including losses. Compare similar deal sizes and customer segments over the same sales window. If contribution falls, investigate where a smaller discount might have won the same business.

[Try the sales example](/dashboard-planner?example=sales)

## SaaS onboarding

A guided tour lifts first-week activation. The tour also creates a sample project for everyone. Can customers repeat the useful task on their own?

Compare the share of all new accounts completing a real task in week one with the share of that same signup group repeating it in week four. Exclude demo events. Wait for the full fourth week and check acquisition channels separately before deciding whether to keep the tour.

[Try the SaaS onboarding example](/dashboard-planner?example=saas)

## Training

Learners rate a workshop highly. A month later, ask them to describe a decision they made differently. Which part of the workshop helped them make it?

Keep the invitation list, including people who stopped early. Report how many people described a changed decision and how many never replied. A missing reply leaves an open question. Ask a few learners what made the exercise hard to apply before recording another lesson.

[Try the training example](/dashboard-planner?example=training)

## Write the data brief before building the dashboard

Ask someone who will use the dashboard to finish this sentence.

> If we saw ___, we would change ___.

For each answer, write down what one record represents, the dates and identifiers you need, and how long to wait for an outcome. Separate what you have from what you can calculate, what you need to connect and what you must start recording. Save a place for a manual check. Reading five cases can reveal a missing explanation, even though it cannot establish how often that explanation applies.

## A 20-minute exercise for your next meeting

- Minutes 0–3. Show the headline result and ask everyone to write down a decision independently.
- Minutes 3–7. Imagine someone had a worse experience despite the improvement. Reveal the countermeasure and let people change their minds.
- Minutes 7–12. Find two explanations that fit. Choose a record that could help distinguish them.
- Minutes 12–17. Agree on the smallest reversible change, what you expect and what would make you stop.
- Minutes 17–20. Name the person who will check the evidence and put the return visit on an existing agenda.

Open that next meeting by reading the original prediction aloud. What surprised you, whose experience differed and what will you do differently?

[Open Dashboard Planner](/dashboard-planner) or [download the complete white paper and review worksheet (PDF)](/every-improvement-deserves-a-question-about-cost.pdf).
