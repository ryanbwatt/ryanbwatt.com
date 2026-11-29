---
title: Brief
nav: false
description: Ryan Watt's daily enterprise AI news brief, played as a five-minute quiz on his phone.
---

I get a brief on enterprise AI every morning, and I was skimming it rather than
learning from it. So the run that writes the brief also writes a short quiz
from it, and the quiz lives on my phone's Home Screen. It's at
[brief-game.pages.dev](https://brief-game.pages.dev).

**A round.** Six to eight questions, each built from a news item or job posting
in that day's brief: true or false, who did it, a number to guess, and what it
means for a customer team. Every answer is followed by a two-sentence takeaway
and a link to the source. The last screen lists three things I could say to a
customer that day.

**Review.** A question I get wrong comes back two days later, then again a week
after the miss. On Sundays the round adds every question still waiting for
review.

**How it's built.** Claude runs the brief at 7 a.m. and writes the day's
questions to one file in a GitHub repository. The file is checked against a
fixed format before it's saved, and a failed check shows up in that morning's
email. Cloudflare Pages publishes the change in about a minute. The app is
three hand-written files with no framework, and it works offline. Scores and
the review queue stay on the phone. There are no accounts and no tracking.

**What goes in.** Public news and public job postings only. Email, calendar,
tasks and anything from work stay out.
