# AI Sales Agent Sprint — live content export

Exported 2026-12-01 (read-only) from the live app, cohort id 2878, workshop code AGENT53.
Content only. No participant names, notes or responses.

## Cohort settings participants see

**Home message**

Welcome to the AI Sales Agent Sprint from MKTNG and IQmeetEQ. Scott Eggert and Anthony Trunzo will help you build your own AI assistant, one week at a time.

**Facilitator message** — heading: From Scott and Anthony

Each week's sections open at the start of that week's session. Your notes save automatically, and everything here stays available between sessions.

**Workbook brand line:** MKTNG and IQmeetEQ

## Groups

1. Before Week 1 — open — 2 sections
2. Week 1 — Morning Brief — open — 12 sections
3. Week 2 — Follow-Up — open — 7 sections
4. Week 3 — Scorecard — open — 7 sections
5. Week 4 — Chief of Staff — open — 7 sections
6. After the Sprint — open — 4 sections

---

## Group 1: Before Week 1 (open)

### 1.1 Get ready

Section id: `generic_19076`

**Block 0 · Text**

Do these three things before Session 1 on Thursday, December 10. They take about 15 minutes. If any of them isn't done, you won't be able to build in the session. Mark each one Done and click Submit. You can come back and update your answers. Then do Your context interview, the next section.

**Block 1 · Poll** — name: Readiness check

- Question `paid-plan`: Buy Premium or higher, using your work email.
  - Details: Choose a plan at [x.ai/pricing](https://x.ai/pricing).
  - Choices (pick one): Done · Not yet
- Question `grok-opens`: Install Grok Bot on your computer and sign in.
  - Details: Download it at [x.ai/bot](https://x.ai/bot). Don't build any Bots yet; we build the first one together.
  - Choices (pick one): Done · Not yet
- Question `connected`: Connect your work calendar, work email and CRM.
  - Details: Before you connect, have your business owner or sales leader sign the Leader Approval form. Download it below. / In Grok Bot, click **Connect apps** in the sidebar, then connect your work calendar and work email. If you use a CRM such as HubSpot or Salesforce, connect it too. Choose read-only access wherever it's offered. You may need to ask whoever manages your accounts for help.
  - Choices (pick one): Done · Not yet
  - Comment box: What's blocking you?

**Block 2 · Download button** — label: Download Leader Approval (file: Owner_Approval_Form_V20261123A.pdf)

### 1.2 Your context interview

Section id: `generic_19087`

**Block 0 · Text**

Do this after Get ready. It takes about 20 to 25 minutes. A regular Grok chat interviews you about your work and writes a one-page document. Your assistant uses it from Session 1 on, so your first brief already knows what you sell and who buys from you.

**Block 1 · Callout** (insight, title: Optional: talk instead of type)

> The interview asks a lot of questions. Answering out loud is faster. Wispr Flow (wisprflow.ai) turns what you say into text in any app on Mac, Windows, iPhone and Android, and has a free plan.

**Block 2 · Steps** (numbered)

1. **If you use ChatGPT or Claude, start there.** This step is optional. Copy the first box, paste it into a new chat in the one you use, and press Enter. Read its answer and take out anything personal and any client names.
2. **Open a new regular Grok chat.** Use a regular Grok chat, not Grok Bot.
3. **Copy the Interview box and paste it.** At the end, paste what ChatGPT or Claude wrote, and a short bio or your LinkedIn About section if you have one. It can't read LinkedIn on its own. Then press Enter.
4. **Answer its questions.** It asks for your website, reads it, then checks its guesses with you in short rounds. Say yes to what's right and correct what isn't.
5. **Save the document it writes.** Copy it and paste it into Your context below.

**Block 3 · Copy box** — label: Optional: ask ChatGPT or Claude

```text
Write up what you know about me and my work, under these headings: my role and company, what I sell and to whom, who buys from me, how I write and talk to customers, my current priorities, and what an assistant should never do for me. Use only what you actually know, and say which headings you have nothing for. Leave out anything personal that isn't about my work.
```

**Block 4 · Copy box** — label: Interview

```text
Open this link and follow the interview instructions in it exactly:
https://raw.githubusercontent.com/MKTNGco/sales-agent-skills/main/grill-me-sales/SKILL.md

Start by asking who I am. Here's anything I already have:
```

**Block 5 · Form** — name: Your context

- Field `context-doc`
  - Label: YOUR CONTEXT
  - Heading: Your context document
  - Help text: Paste the document the interview wrote. Leave out client names.

**Block 6 · Poll** — name: Interview check

- Question `context-done`: Is your context document saved?
  - Choices (pick one): Done · Not yet

---

## Group 2: Week 1 — Morning Brief (open)

### 2.1 Before we start

Section id: `generic_19077`

**Block 0 · Text**

Before we build: rate where you're starting, tell us where you track your deals, and name one task you'd hand off.

**Block 1 · Text**

How confident are you today? 1 = not at all, 5 = very.

**Block 2 · Poll** — name: Where you're starting

- Question `conf-setup`: Setting up an AI assistant for my work
  - Choices (pick one): 1 · 2 · 3 · 4 · 5
- Question `conf-check`: Checking an AI result against where it came from
  - Choices (pick one): 1 · 2 · 3 · 4 · 5
- Question `conf-correct`: Correcting an AI assistant in plain words
  - Choices (pick one): 1 · 2 · 3 · 4 · 5
- Question `conf-voice`: Getting AI drafts that sound like me
  - Choices (pick one): 1 · 2 · 3 · 4 · 5
- Question `conf-tracking`: Tracking my sales activity without filling it in by hand
  - Choices (pick one): 1 · 2 · 3 · 4 · 5
- Question `conf-explain`: Explaining to my owner what AI can safely do for our team
  - Choices (pick one): 1 · 2 · 3 · 4 · 5

**Block 3 · Poll** — name: Your deals

- Question `deal-tracking`: Where do you track your deals?
  - Choices (pick one): A CRM · A spreadsheet · Nowhere yet
  - Comment box: Which CRM or spreadsheet?

**Block 4 · Form** — name: One thing

- Field `one-thing`
  - Label: ONE THING
  - Heading: If you could hand one task off tomorrow, what would it be?
  - Help text: One sentence. Something you do every week.

### 2.2 Name your assistant

Section id: `generic_19078`

**Block 0 · Steps** (numbered)

1. **Click + (New Bot).** It's at the top of the sidebar in Grok Bot.
2. **Give it a name you'll want to talk to every day.** A first name or a title like Chief of Staff. Pick a shape and color, and click Create.
3. **Check the sidebar.** Your assistant appears there.

**Block 1 · Text**

On a team account, + may open a menu. Choose Create a Bot.

**Block 2 · Callout** (insight, no title)

> This is your one assistant for your work. It takes on more jobs over the next four weeks. Keep its world narrow: your work, your accounts, nothing personal.

**Block 3 · Form** — name: Your assistant

- Field `bot-name`
  - Label: NAME
  - Heading: Your assistant's name
  - Help text: (none)
- Field `w1-job`
  - Label: FIRST JOB
  - Heading: Its first job, the morning brief, in one sentence
  - Help text: Example: 'Every weekday, brief me on today's meetings, the deals in my CRM that need attention and the follow-ups I owe, with where each came from.'

### 2.3 Set your first guardrail

Section id: `generic_19079`

**Block 0 · Steps** (numbered)

1. **In Grok Bot, go to Settings → General → Bot → Custom Rules.**
2. **Add an Ask first rule.** Copy the box below and paste it as the rule.

**Block 1 · Copy box** — label: Ask first rule

```text
Ask me before sending any message or changing any record.
```

**Block 2 · Callout** (insight, title: You should see)

> Your rule listed under Custom Rules.

**Block 3 · Callout** (rule, no title)

> Most Grok Bot actions run without asking. This rule makes your assistant ask you first. Loosen it only for a job it has done right many times.

**Block 4 · Callout** (rule, title: TO CONFIRM)

> [TO CONFIRM: whether one Ask first rule covers every Bot. If it covers only one, the Follow-Up, Scorecard and Chief of Staff setups each repeat this step.]

### 2.4 Give it its first job

Section id: `generic_19080`

**Block 0 · Steps** (numbered)

1. **Click Copy** on the Your setup box below.
2. **Open your assistant** in Grok Bot, paste into the chat, and press Enter.
3. **Add your context.** If you saved Your context before the session, copy the Add your context box, paste it into your assistant, and press Enter.

**Block 1 · Callout** (insight, title: You should see)

> Your assistant replies that it's ready. If it starts working on something, type: Wait for today's information.

**Block 2 · Copy box** — label: Your setup

```text
Your name is [link: Name your assistant → bot-name]. Your first job is the morning brief: [link: Name your assistant → w1-job]

Use my connected calendar, email and CRM, and only the records I approve. List today's meetings, the deals that need attention and the follow-ups I owe, and show where each item came from. Keep suggestions separate from facts. Say what is missing or out of date. Return the brief here. Do not send messages or change business records. Ask before using another source. Remember this job and these boundaries. Reply that you're ready, then wait.
```

**Block 3 · Copy box** — label: Add your context

```text
Remember this about me and my business from now on, and use it in everything you do for me:

[link: Your context interview → context-doc]
```

### 2.5 Run your first brief

Section id: `generic_19081`

**Block 0 · Steps** (numbered)

1. **Copy the box below.**
2. **Paste it into your assistant,** add today's date and your time zone at the end, and press Enter.

**Block 1 · Callout** (insight, title: You should see)

> Today's meetings and the follow-ups you owe, each with where it came from: your calendar or your email.

**Block 2 · Copy box** — label: Ask for today's brief

```text
Prepare my brief for today. Use my connected calendar, work email and CRM, and show where each item came from. Today's date and my time zone:
```

### 2.6 Check it

Section id: `generic_19082`

**Block 0 · Steps** (bulleted)

- **Every meeting:** is every meeting on today's calendar in the brief?
- **Times:** are the times right?
- **Follow-ups:** is every follow-up real? Find the email it came from.
- **Sources:** does every item say where it came from?

**Block 1 · Text**

**Share one line.** Type one line from your brief and where it came from, then click Submit. We'll put a few on the Board. Leave out client names.

**Block 2 · Form** — name: One line

- Field `one-line`
  - Label: ONE LINE
  - Heading: One line from your brief, and where it came from
  - Help text: Example: 10:00 call with a new prospect, from my Google Calendar.

### 2.7 Fix one thing and run it again

Section id: `generic_19083`

**Block 0 · Steps** (numbered)

1. **Pick one thing** the brief got wrong.
2. **Tell your assistant,** in plain words, what to change.
3. **Ask for the brief again.**

**Block 1 · Copy box** — label: Example correction

```text
Leave personal appointments out of the brief. Remember this from now on.
```

**Block 2 · Callout** (rule, no title)

> End a lasting fix with "Remember this from now on." Also add it to Your context in Before Week 1, so you keep one copy of everything your assistant should know. The Companion doesn't update Grok Bot for you.

### 2.8 Keep the working version

Section id: `generic_19084`

**Block 0 · Steps** (numbered)

1. **When the brief looks right,** copy the box below.
2. **Paste it into your assistant** and press Enter.

**Block 1 · Copy box** — label: Keep this version

```text
Use this as your standing instruction from now on.
```

### 2.9 Set the daily routine

Section id: `generic_19085`

**Block 0 · Steps** (numbered)

1. **Copy the box below.**
2. **Paste it,** add the time you actually check your phone in the morning at the end, and press Enter.

**Block 1 · Copy box** — label: Every weekday

```text
Every weekday, prepare my brief the same way you just did and send it to me here. Send it at this time, in my time zone:
```

**Block 2 · Callout** (insight, no title)

> Pick the time that fits your day, not 8:00 by default. As your assistant takes on more jobs, they report through this brief instead of arriving separately, so you don't get five messages at 8 AM Monday.

**Block 3 · Callout** (insight, title: You should see)

> Your assistant confirms the schedule, and a routine for your brief appears under Routines in the right panel.

**Block 4 · Callout** (insight, no title)

> Your first scheduled brief arrives tomorrow morning. A new routine waits for its first scheduled time.

**Block 5 · Callout** (rule, title: TO CONFIRM)

> [TO CONFIRM: how participants create a routine (a chat message like this one, or a Routines button) and where it shows]

### 2.10 Homework: three mornings

Section id: `generic_19086`

**Block 0 · Text**

Today's practice run counts as Run 1. Your assistant now sends your brief on its own. Check it on the next two working mornings. About 10 minutes each.

**Block 1 · Text**

**Before tomorrow morning:** install Grok Bot on your phone and sign in with the same account, so you can read your brief anywhere. iPhone: [App Store](https://apps.apple.com/app/id6794501026). Android: [Google Play](https://play.google.com/store/apps/details?id=ai.x.grok.bot).

**Block 2 · Text**

**Each morning**

**Block 3 · Steps** (numbered)

1. **Open the brief your assistant sent you.** If it didn't arrive, ask for it with the box in Run your first brief.
2. **Check it** with the checklist in Check it.
3. **Tell it one thing to change.**

**Block 4 · Callout** (insight, no title)

> Your assistant should remember its job and rules from the day before. If a brief comes back without them, copy the Your setup box from Give it its first job, paste it into your assistant, and ask for the brief again.

**Block 5 · Form** — name: Week 1 runs

- Field `run-1`
  - Label: RUN 1
  - Heading: Today in class: what it got wrong, and what you told it
  - Help text: Leave out client names.
- Field `run-2`
  - Label: RUN 2
  - Heading: Morning 2: what it got wrong, and what you told it
  - Help text: Leave out client names.
- Field `run-3`
  - Label: RUN 3
  - Heading: Morning 3: what it got wrong, and what you told it
  - Help text: Leave out client names.

**Block 6 · Poll** — name: Did the brief match your calendar?

- Question `run-1-status`: Run 1
  - Choices (pick one): Checked and ready · Needs revision · Run pending
- Question `run-2-status`: Run 2
  - Choices (pick one): Checked and ready · Needs revision · Run pending
- Question `run-3-status`: Run 3
  - Choices (pick one): Checked and ready · Needs revision · Run pending

### 2.11 Optional: the missing-detail test

Section id: `generic_19088`

**Block 0 · Text**

This one is optional. We'll show it live in a session. About 5 minutes. This shows what your assistant does when information is missing.

**Block 1 · Steps** (numbered)

1. **Save tomorrow's schedule as a text file** and delete one meeting's time.
2. **Attach the file** in your assistant.
3. **Copy the box below,** paste it, and press Enter.

**Block 2 · Copy box** — label: Test copy only

```text
Use only this test copy for this run. Do not supply missing details from previous messages, memory or connected accounts. Prepare the brief and explicitly identify information you cannot verify from this copy.
```

**Block 3 · Callout** (insight, title: You should see)

> The brief says that meeting's time is missing, instead of filling it in.

**Block 4 · Form** — name: (none)

- Field `missing-detail-result`
  - Label: WHAT IT DID
  - Heading: What did your assistant do with the missing time?
  - Help text: (none)

### 2.12 Before Week 2

Section id: `generic_19089`

**Block 0 · Text**

Have these ready for Session 2. They go into Grok Bot, not the Companion.

**Want to experiment before Session 2?** Make a separate Bot for that, and leave your assistant as it is. We build in a set order for a reason.

**Block 1 · Steps** (numbered)

1. **Three emails you've sent that sound like you at your best.** Copy them into a document and remove client names.
2. **Your notes from one recent meeting.** Rough notes are fine.

---

## Group 3: Week 2 — Follow-Up (open)

### 3.1 Your voice rules

Section id: `generic_19090`

**Block 0 · Callout** (quote, title: What gives AI email away)

> Overeager openers. Lists of three. Stacked adjectives. "I hope this finds you well." A summary paragraph at the end.

**Block 1 · Form** — name: (none)

- Field `w2-use`
  - Label: WORDS I USE
  - Heading: Words and phrases you use
  - Help text: Example: "Quick question," "Here's where we are."
- Field `w2-never`
  - Label: WORDS I NEVER USE
  - Heading: Words you'd never write
  - Help text: Example: "Synergy," "circle back," "I hope this finds you well."
- Field `w2-length`
  - Label: LENGTH
  - Heading: How long your emails run
  - Help text: Example: "Five sentences or fewer."
- Field `w2-signoff`
  - Label: SIGN-OFF
  - Heading: How you sign off
  - Help text: Example: "Thanks, Mike"
- Field `w2-formality`
  - Label: FORMALITY
  - Heading: New contacts versus long-time ones
  - Help text: Example: "Formal with new contacts, first names after the first meeting."

### 3.2 Never send without review

Section id: `generic_19091`

**Block 0 · Callout** (stop, no title)

> A person reviews these before they go out, every time: pricing, schedule commitments, anything about a complaint or a safety issue, and anything going to a public agency.

**Block 1 · Callout** (insight, title: The dignity check)

> Would the customer be fine reading this if they knew a Bot drafted it?

**Block 2 · Form** — name: Never-send additions

- Field `w2-review-list`
  - Label: ADD YOUR OWN
  - Heading: What would you add for your business?
  - Help text: Examples: change orders, bid numbers or safety incidents in the trades; discount approvals or contract terms in other businesses.

### 3.3 What a strong follow-up says

Section id: `generic_19092`

**Block 0 · Cards** (3 columns)

- **THEIR PROBLEM** — Recap it in their words, not yours.
- **THE NEXT STEP** — Confirm it, with a date.
- **ONE USEFUL THING** — Something they didn't ask for but will use.

### 3.4 Set up Follow-Up

Section id: `generic_19093`

**Block 0 · Steps** (numbered)

1. **Click + (New Bot)** in Grok Bot.
2. **Type Follow-Up.** Pick a shape and color, and click Create.
3. **Fill in Follow-Up's job** below.
4. **Click Copy** on the setup box, paste it into Follow-Up, and press Enter.
5. **Paste the three emails** you saved before this session.

**Block 1 · Callout** (insight, title: You should see)

> Follow-Up says it's ready for your meeting notes.

**Block 2 · Form** — name: Follow-Up job

- Field `w2-job`
  - Label: JOB
  - Heading: Follow-Up's one job, in one sentence
  - Help text: Example: 'After a meeting, draft a follow-up email from my notes.'

**Block 3 · Copy box** — label: Follow-Up setup

```text
Your name is Follow-Up. Your one job is: [link: Set up Follow-Up → w2-job]

When I give you notes from a meeting, draft a follow-up email for me to review. Do not send anything. Every follow-up does three things: recaps their problem in their words, confirms the next step with a date, and adds one useful thing they didn't ask for.

Flag these for my review every time: pricing, schedule commitments, anything about a complaint or a safety issue, and anything going to a public agency.
My additions to that list: [link: Never send without review → w2-review-list]

MY CONTEXT
[link: Your context interview → context-doc]

MY VOICE
Words I use: [link: Your voice rules → w2-use]
Words I never use: [link: Your voice rules → w2-never]
Length: [link: Your voice rules → w2-length]
Sign-off: [link: Your voice rules → w2-signoff]
Formality: [link: Your voice rules → w2-formality]

Next I'll paste three emails that sound like me at my best. Reply that you're ready for meeting notes, then wait.
```

### 3.5 Draft your first follow-up

Section id: `generic_19094`

**Block 0 · Steps** (numbered)

1. **Copy the first box** and paste it into Follow-Up.
2. **Replace the brackets** with the meeting notes you saved, and press Enter.
3. **Edit the draft** until you'd send it.
4. **Copy the second box,** paste it with your edited version, and press Enter.

**Block 1 · Copy box** — label: Draft from my notes

```text
Here are my notes from my meeting with [who] on [date]:

[paste your notes]

Draft the follow-up.
```

**Block 2 · Copy box** — label: Here's what I sent

```text
Here's the version I sent. Note what I changed and do it that way next time:

[paste your edited version]
```

### 3.6 Homework: two real follow-ups

Section id: `generic_19095`

**Block 0 · Text**

Run Follow-Up after two real meetings this week. Edit each draft, then paste your edited version back with the second box in Draft your first follow-up. About 15 minutes each.

**Block 1 · Form** — name: Week 2 follow-ups

- Field `meeting-1`
  - Label: MEETING 1
  - Heading: What did you change most in the first draft?
  - Help text: Leave out client names.
- Field `meeting-2`
  - Label: MEETING 2
  - Heading: What did you change most in the second draft?
  - Help text: Leave out client names.

**Block 2 · Poll** — name: Week 2 check

- Question `pasted-back`: Did you paste your edited versions back to Follow-Up?
  - Choices (pick one): Both · One · Neither
- Question `colleague-spotted`: Did a colleague spot which email the Bot drafted?
  - Choices (pick one): Yes · No · Didn't ask

### 3.7 Before Week 3

Section id: `generic_19096`

**Block 0 · Text**

Have these ready for Session 3.

**Block 1 · Steps** (numbered)

1. **Your weekly targets:** calls, meetings, proposals out and follow-ups sent. If you don't have them in writing, ask your manager this week.
2. **Your deal list.** If you connected your CRM in Get ready, you're set. If you use a CRM and haven't connected it, connect it before Session 3. If you don't keep a deal list, make a Google Sheet with one row per open deal: name, company, stage, next step.

---

## Group 4: Week 3 — Scorecard (open)

### 4.1 In this session

Section id: `generic_20426`

**Block 0 · Text**

**Guest: Jeff Soares.** Jeff joins us for about 20 minutes.

**Block 1 · Text**

**Across a team.** Scott shows what this looks like for a whole sales team: proposals, site analytics and dashboards.

### 4.2 Your weekly targets

Section id: `generic_19097`

**Block 0 · Text**

Enter the targets you agreed with your manager. If you don't have any yet, enter your best guess and agree them this week.

**Block 1 · Form** — name: (none)

- Field `w3-calls`
  - Label: CALLS
  - Heading: Calls per week
  - Help text: (none)
- Field `w3-meetings`
  - Label: MEETINGS
  - Heading: Meetings per week
  - Help text: (none)
- Field `w3-proposals`
  - Label: PROPOSALS
  - Heading: Proposals out per week
  - Help text: (none)
- Field `w3-followups`
  - Label: FOLLOW-UPS
  - Heading: Follow-ups sent per week
  - Help text: (none)
- Field `w3-agreed`
  - Label: AGREED WITH
  - Heading: Who you agreed these with
  - Help text: (none)

### 4.3 Set up Scorecard

Section id: `generic_19098`

**Block 0 · Steps** (numbered)

1. **Click + (New Bot)** in Grok Bot.
2. **Type Scorecard.** Pick a shape and color, and click Create.
3. **Fill in Scorecard's job** below.
4. **Click Copy** on the setup box, paste it into Scorecard, and press Enter.
5. **Connect your deals.** Paste your deal list's Google Sheet link and press Enter.

**Block 1 · Callout** (rule, title: TO CONFIRM)

> [TO CONFIRM: the step for participants who use a CRM, which depends on which CRMs Grok Bot connects to]

**Block 2 · Callout** (insight, title: You should see)

> Scorecard says it's ready to count your week.

**Block 3 · Form** — name: Scorecard job

- Field `w3-job`
  - Label: JOB
  - Heading: Scorecard's one job, in one sentence
  - Help text: Example: 'Every Friday, count my week against my targets and tell me where I'm short.'

**Block 4 · Copy box** — label: Scorecard setup

```text
Your name is Scorecard. Your one job is: [link: Set up Scorecard → w3-job]

Count only from my connected calendar, my sent email and my deal list or CRM. For every number, say where it came from. If you can't count something, say so instead of estimating. Do not send messages or change business records.

My weekly targets: calls [link: Your weekly targets → w3-calls], meetings [link: Your weekly targets → w3-meetings], proposals out [link: Your weekly targets → w3-proposals], follow-ups sent [link: Your weekly targets → w3-followups].

MY CONTEXT
[link: Your context interview → context-doc]

Reply that you're ready to count my week, then wait.
```

### 4.4 Run your first count

Section id: `generic_19099`

**Block 0 · Steps** (numbered)

1. **Copy the "Count my week" box,** paste it into Scorecard, change the date and time zone, and press Enter.
2. **Check one number** against your records.
3. **Copy the "Every Friday" box,** paste it into Scorecard, change the time and time zone, and press Enter.

**Block 1 · Copy box** — label: Count my week

```text
Count my week so far, from Monday through today, [date], [time zone]. Show each number next to its target and where it came from.
```

**Block 2 · Copy box** — label: Every Friday

```text
Every Friday at [3:00 PM], [time zone], count my week the same way and send it to me here.
```

**Block 3 · Callout** (insight, title: You should see)

> Each count next to its target, with its source. After the second box, a routine for your scorecard appears under Routines in the right panel.

### 4.5 Homework: Friday's scorecard

Section id: `generic_19100`

**Block 0 · Steps** (numbered)

1. **On Friday, open the scorecard Scorecard sent you.** If it didn't arrive, ask for it with the "Count my week" box in Run your first count.
2. **Pick one count** and check it against your sent folder or calendar.

**Block 1 · Form** — name: Friday's scorecard

- Field `scorecard`
  - Label: SCORECARD
  - Heading: Paste your scorecard
  - Help text: Blurring the numbers is fine. Leave out client names.

**Block 2 · Poll** — name: Was the count right?

- Question `count-accuracy`: How close was the count you checked?
  - Choices (pick one): Right · Off by a little · Off by a lot
  - Comment box: Which count did you check?

### 4.6 Homework: invite your owner

Section id: `generic_19101`

**Block 0 · Steps** (numbered)

1. **Copy the invitation** below.
2. **Fill in the brackets** and send it to your owner or sales leader.
3. **Write their name and title** in the box below.

**Block 1 · Copy box** — label: Invitation

```text
Hi [name],
Next Thursday, January 14 at [time] is the last session of the AI Sales Agent Sprint. I'll show the crew of AI assistants I built: a morning brief, follow-up drafts and a weekly scorecard. It's 60 minutes, and the link is [link]. Can you join?
[Your name]
```

**Block 2 · Form** — name: Week 4 invites

- Field `owner`
  - Label: OWNER
  - Heading: Who you invited
  - Help text: Name and title.

### 4.7 Before Week 4

Section id: `generic_19102`

**Block 0 · Steps** (numbered)

1. **Check all three Bots this week,** so your demo shows real results: this week's briefs, a follow-up draft, and Friday's scorecard.

---

## Group 5: Week 4 — Chief of Staff (open)

### 5.1 In this session

Section id: `generic_20427`

**Block 0 · Text**

**Across a team.** Scott shows what this looks like for a whole sales team: proposals, site analytics and dashboards.

### 5.2 Your crew

Section id: `generic_19103`

**Block 0 · Text**

From here on, Chief of Staff is the one Bot you talk to. It reads your crew list in the box below and sends each request to the right Bot.

**Block 1 · Steps** (numbered)

1. **Click + (New Bot)** in Grok Bot.
2. **Type Chief of Staff.** Pick a shape and color, and click Create.
3. **Click Copy** on the box below, paste it into Chief of Staff, and press Enter.

**Block 2 · Copy box** — label: Chief of Staff setup

```text
Your name is Chief of Staff. Your one job is: take my requests and send each one to the right Bot.

MY CREW
- Morning Brief: [link: Name your assistant → w1-job]
- Follow-Up: [link: Set up Follow-Up → w2-job]
- Scorecard: [link: Set up Scorecard → w3-job]

When I ask for something, tell me which Bot it belongs to and hand it to that Bot. If you can't hand it off, give me the exact request to paste into that Bot. Do not send messages or change business records. Reply that you're ready, then wait.
```

**Block 3 · Callout** (insight, title: You should see)

> Chief of Staff says it's ready.

**Block 4 · Callout** (rule, title: TO CONFIRM)

> [TO CONFIRM: depends on testing whether one Bot reliably hands work to another on a participant account. Handoffs appear in the receiving Bot's own chat, not in a group chat (confirmed in docs, Nov 9).]

### 5.3 Try it

Section id: `generic_19104`

**Block 0 · Copy box** — label: Tomorrow

```text
Get me ready for tomorrow.
```

**Block 1 · Copy box** — label: A follow-up

```text
Draft a follow-up from these notes: [paste notes]
```

**Block 2 · Copy box** — label: My week

```text
How's my week looking against my targets?
```

**Block 3 · Callout** (insight, title: You should see)

> Each request goes to the right Bot, or Chief of Staff tells you which Bot to ask and what to paste.

### 5.4 Rules of the road

Section id: `generic_19105`

**Block 0 · Callout** (rule, no title)

> Every Bot on one account shares the same files and logins. Connect only what you need. A person reviews before anything is sent. Keep personal and work on separate accounts. Know your company's AI policy, or ask your owner to write one.

**Block 1 · Text**

Your Ask first rule from Week 1 still applies. Loosen it only for a job a Bot has done right many times.

### 5.5 Your demo

Section id: `generic_19106`

**Block 0 · Callout** (rule, title: TO CONFIRM)

> [TO CONFIRM: everyone prepares a demo and two are shared (current draft), or three or four volunteers at 4 minutes each (Scott's outline)]

**Block 1 · Text**

**Show these three, in 4 minutes**

**Block 2 · Steps** (bulleted)

- **Today's brief,** and one thing you corrected.
- **A follow-up draft** next to the version you sent.
- **This week's scorecard.**

### 5.6 What's next

Section id: `generic_19107`

**Block 0 · Form** — name: What's next

- Field `run-myself`
  - Label: RUN MYSELF
  - Heading: What you'll keep running yourself
  - Help text: (none)
- Field `team-systems`
  - Label: TEAM SYSTEMS
  - Heading: What would need your team's systems (CRM, shared inbox, proposals)
  - Help text: (none)
- Field `build`
  - Label: BUILD
  - Heading: What would need a build (dashboards, tracking, integrations)
  - Help text: (none)

### 5.7 Closing survey

Section id: `generic_19108`

**Block 0 · Text**

How confident are you now? 1 = not at all, 5 = very.

**Block 1 · Poll** — name: Closing survey

- Question `conf-setup`: Setting up an AI assistant for my work
  - Choices (pick one): 1 · 2 · 3 · 4 · 5
- Question `conf-check`: Checking an AI result against where it came from
  - Choices (pick one): 1 · 2 · 3 · 4 · 5
- Question `conf-correct`: Correcting an AI assistant in plain words
  - Choices (pick one): 1 · 2 · 3 · 4 · 5
- Question `conf-voice`: Getting AI drafts that sound like me
  - Choices (pick one): 1 · 2 · 3 · 4 · 5
- Question `conf-tracking`: Tracking my sales activity without filling it in by hand
  - Choices (pick one): 1 · 2 · 3 · 4 · 5
- Question `conf-explain`: Explaining to my owner what AI can safely do for our team
  - Choices (pick one): 1 · 2 · 3 · 4 · 5
- Question `bots-running`: Which Bots are running on your account now?
  - Choices (pick several): Morning Brief · Follow-Up · Scorecard · Chief of Staff
- Question `pace`: The pace was:
  - Choices (pick one): Too slow · About right · Too fast
- Question `recommend`: How likely are you to recommend this Sprint to another salesperson? (0–10)
  - Choices (pick one): 0 · 1 · 2 · 3 · 4 · 5 · 6 · 7 · 8 · 9 · 10
  - Comment box: What would you change?

---

## Group 6: After the Sprint (open)

### 6.1 Keep it running

Section id: `generic_19109`

**Block 0 · Text**

**Once a week**

**Block 1 · Steps** (bulleted)

- **The brief:** check it against your calendar once.
- **Follow-up drafts:** if they drift from your voice, add a rule in Your voice rules (Week 2) and paste the Follow-Up setup again.
- **The scorecard:** check that its counts match your records.

**Block 2 · Callout** (rule, no title)

> Corrections go in Your context (Week 1) or Your voice rules (Week 2). Then copy the updated setup and paste it into that Bot.

### 6.2 Day 30 check-in

Section id: `generic_19110`

**Block 0 · Poll** — name: Day 30 check-in

- Question `still-using`: What are you still using?
  - Choices (pick several): Morning Brief · Follow-Up · Scorecard · Chief of Staff · None
- Question `team-version`: Would you want a version for your whole team?
  - Choices (pick one): Yes · Maybe · No
  - Comment box: What saved you the most time?

### 6.3 Recordings

Section id: `generic_19111`

**Block 0 · Text**

Each session's recording is linked here after the session.

### 6.4 Troubleshooting

Section id: `generic_19112`

**Block 0 · Callout** (rule, title: TO CONFIRM)

> [TO CONFIRM: add the troubleshooting sheet here as a Download button once it's written]
