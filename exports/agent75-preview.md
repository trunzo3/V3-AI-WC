# AGENT75 dry run — nothing has been changed

Read from the live app on Dec 9, 2026. AGENT53 is cohort 2878 (groups: Before Week 1, Week 1 — Morning Brief, both open; 14 sections).

## A. Library sections from the removed groups

All 23 are unused by every cohort (no cohort rows, no form or poll responses). **Proposed: delete all 23.**

| Group | Library sections (id) |
|---|---|
| Week 2 — Follow-Up | Your voice rules (19090), Never send without review (19091), What a strong follow-up says (19092), Set up Follow-Up (19093), Draft your first follow-up (19094), Homework: two real follow-ups (19095), Before Week 3 (19096) |
| Week 3 — Scorecard | Your weekly targets (19097), Set up Scorecard (19098), Run your first count (19099), Homework: Friday's scorecard (19100), Homework: invite your owner (19101), Before Week 4 (19102) |
| Week 4 — Chief of Staff | Your crew (19103), Try it (19104), Rules of the road (19105), Your demo (19106), What's next (19107), Closing survey (19108) |
| After the Sprint | Keep it running (19109), Day 30 check-in (19110), Recordings (19111), Troubleshooting (19112) |

- Kept because still in use: **none**.
- "Your voice rules" has 5 saved notes, all yours (Anthony Trunzo, test entries). Deleting the section leaves them unreachable; nothing else uses them.
- Not touched: two unused "In this session" sections (20426, 20427) in the same topic. They weren't in those groups.
- **What Archive does (from the code):** it only sets a flag that moves the section into the collapsed "Archived" list of the Section library; it doesn't remove it from any cohort, hide it from participants, or delete anything.

## B. Shared (built-in or seeded) sections

None. All 14 AGENT53 sections are admin-created library sections, so the duplicate gives AGENT75 its own copy of each. No "Make editable" needed.

The duplicate also copies the Leader Approval PDF attached to Get ready, and rewrites copy-box links to the copies. After duplicating I will check that "Give it its first job" points at AGENT75's own "Name your assistant" (bot-name, w1-job) and "Your context interview" (context-doc), not 19078 / 19087. The ids shown in section C below are AGENT53's; they change in AGENT75.

## C. AGENT75 sections, in order (all in "Week 1 — Morning Brief", open; "Before Week 1" deleted)

Format notes:
- Every step title starts "Step N." and names the window when it changes. The app shows the whole step title in bold, so button and screen names in it are bold too.
- Each steps block that's split for an image uses bullets instead of auto-numbers (an auto-numbered block restarts at 1 after each image), so the number is in the title.
- Every image is 800 wide, centered, alt text = caption, SVG "<label> — screenshot goes here" uploaded to that AGENT75 section.
- "Kept" blocks are copied as is from AGENT53 unless marked "edited". Field keys are unchanged everywhere.

### 1. Get ready

1. **Text**: Already installed Grok Bot and connected your work calendar and email? Skip to 2.
2. **Step 1. In your web browser: open x.ai/pricing.** — x.ai/pricing (https://x.ai/pricing) You should see: the Grok plans side by side.
3. 🖼 **[S1_img1]** placeholder — caption/alt: "The plans are listed side by side on the x.ai pricing page."
4. **Step 2. Choose Premium or higher and pay, signed in with your work email.** — You should see: a confirmation that your plan is active.
5. 🖼 **[S1_img2]** placeholder — caption/alt: "The confirmation appears after checkout."
6. **Step 3. Open x.ai/bot and click Download.** — x.ai/bot (https://x.ai/bot) You should see: the installer downloading.
7. 🖼 **[S1_img3]** placeholder — caption/alt: "The Download button is on the Grok Bot page."
8. **Step 4. On your computer: open the installer and install Grok Bot.** — You should see: Grok Bot opens.
9. **Step 5. In Grok Bot: click Sign in and sign in with your work account.** — You should see: the Grok Bot home screen with the sidebar on the left.
10. 🖼 **[S1_img4]** placeholder — caption/alt: "After you sign in, the sidebar is on the left."
11. **Step 6. Click Connect apps in the sidebar.** — You should see: a list of apps you can connect.
12. 🖼 **[S1_img5]** placeholder — caption/alt: "Connect apps is in the left sidebar."
13. **Step 7. Connect your work calendar.** — You should see: your calendar marked as connected.
14. 🖼 **[S1_img6]** placeholder — caption/alt: "Your calendar shows as connected in the list."
15. **Step 8. Connect your work email.** — You should see: your email marked as connected.
16. 🖼 **[S1_img7]** placeholder — caption/alt: "Your email shows as connected in the list."
17. **Step 9. Optional: connect your CRM, such as HubSpot or Salesforce. Choose read-only access if it's offered.** — You should see: your CRM marked as connected.
18. 🖼 **[S1_img8]** placeholder — caption/alt: "Pick read-only access when your CRM offers it."
19. **Callout "Why this matters"**: Your assistant can only brief you on what it can see. Read-only access lets it read your CRM without changing anything. If a connection is blocked, whoever manages your accounts may need to allow it.

### 2. Your context interview

1. **Text**: Already did the Grill Me interview? Copy its final page into Your context below, then skip to 3. Haven't done it? Skip to 3 and do it tonight. Your brief gets noticeably better once it's in.
2. **Callout "Optional: talk instead of type"** _(kept from AGENT53)_: The interview asks a lot of questions. Answering out loud is faster. Wispr Flow (wisprflow.ai) turns what you say into text in any app on Mac, Windows, iPhone and Android, and has a free plan.
3. **Step 1. In Grok: start a new regular chat, not Grok Bot.** — You should see: an empty Grok chat.
4. 🖼 **[S2_img1]** placeholder — caption/alt: "Start a regular Grok chat, not Grok Bot."
5. **Step 2. In the Companion: click Copy on the Interview box below.** — You should see: the button says Copied.
6. **Copy box "Interview"**:

   > Open this link and follow the interview instructions in it exactly:
   > https://raw.githubusercontent.com/MKTNGco/sales-agent-skills/main/grill-me-sales/SKILL.md
   > 
   > Start by asking who I am.
7. **Step 3. In Grok: paste into the chat and press Enter.** — You should see: Grok asks who you are.
8. 🖼 **[S2_img2]** placeholder — caption/alt: "Grok's first question appears under your message."
9. **Step 4. Answer its questions. Say yes to what's right and correct what isn't.** — You should see: a one-page document about you and your business at the end.
10. 🖼 **[S2_img3]** placeholder — caption/alt: "The finished document is Grok's last reply."
11. **Step 5. Click Copy under the document.** — You should see: the copy icon confirms it copied.
12. 🖼 **[S2_img4]** placeholder — caption/alt: "The Copy icon is under Grok's reply."
13. **Step 6. In the Companion: paste it into Your context below.** — You should see: your document in the box. It saves on its own.
14. **Callout "Why this matters"**: Your assistant uses this document from today on, so your first brief already knows what you sell and who buys from you.
15. **Form "Your context"** _(kept from AGENT53, edited)_: `context-doc` "Your context document" (help: Paste the document the interview wrote.)

### 3. Before we start

1. **Text**: Before we build: tell us where you track your deals, and name one task you'd hand off.
2. **Poll "Your deals"** _(kept from AGENT53)_: Where do you track your deals?
3. **Form "One thing"** _(kept from AGENT53)_: `one-thing` "If you could hand one task off tomorrow, what would it be?" (help: One sentence. Something you do every week.)

### 4. Name your assistant

1. **Step 1. In Grok Bot: click + (New Bot) at the top of the sidebar.** — You should see: a screen to name your new Bot. On a team account, + opens a menu first: choose Create a Bot.
2. 🖼 **[S4_img1]** placeholder — caption/alt: "The + (New Bot) button is at the top of the sidebar."
3. **Step 2. Type a name: a first name or a title like Chief of Staff.** — You should see: the name in the Name box.
4. 🖼 **[S4_img2]** placeholder — caption/alt: "Type the name in the Name box."
5. **Step 3. Pick a shape and color, and click Create.** — You should see: your assistant in the sidebar.
6. 🖼 **[S4_img3]** placeholder — caption/alt: "Your new assistant appears in the sidebar."
7. **Step 4. In the Companion: type its name and its first job in Your assistant below.** — You should see: your answers in the boxes. They save on their own.
8. **Callout "Why this matters"**: This is your one assistant for your work. It takes on more jobs over the next four weeks. Keep its world narrow: your work, your accounts, nothing personal.
9. **Form "Your assistant"** _(kept from AGENT53)_: `bot-name` "Your assistant's name"; `w1-job` "Its first job, the morning brief, in one sentence" (help: Example: 'Every weekday, brief me on today's meetings, the deals in my CRM that need attention and the follow-ups I owe, with where each came from.')

### 5. Give it its first job

1. **Step 1. In the Companion: click Copy on the Your setup box below.** — You should see: the button says Copied.
2. **Copy box "Your setup"** _(kept from AGENT53)_:

   > Your name is {{generic_19078:bot-name}}. Your first job is the morning brief: {{generic_19078:w1-job}}
   > 
   > Use my connected calendar, email and CRM, and only the records I approve. List today's meetings, the deals that need attention and the follow-ups I owe, and show where each item came from. Keep suggestions separate from facts. Say what is missing or out of date. Return the brief here. Do not send messages or change business records. Ask before using another source. Remember this job and these boundaries. Reply that you're ready, then wait.
3. **Step 2. In Grok Bot: click your assistant in the sidebar.** — You should see: your assistant's chat.
4. 🖼 **[S5_img1]** placeholder — caption/alt: "Your assistant is in the left sidebar."
5. **Step 3. Paste into the chat and press Enter.** — You should see: your assistant replies that it's ready. If it starts working on something, type: Wait for today's information.
6. 🖼 **[S5_img2]** placeholder — caption/alt: "Your assistant's reply appears under the setup message."
7. **Step 4. In the Companion: click Copy on the Add your context box below. Skip this step and the next if Your context in 2 is empty.** — You should see: the button says Copied.
8. **Copy box "Add your context"** _(kept from AGENT53)_:

   > Remember this about me and my business from now on, and use it in everything you do for me:
   > 
   > {{generic_19087:context-doc}}
9. **Step 5. In Grok Bot: paste into your assistant's chat and press Enter.** — You should see: your assistant confirms it will remember your context.
10. 🖼 **[S5_img3]** placeholder — caption/alt: "The confirmation appears under your context."

### 6. Set your first guardrail

1. **Text**: Grok Bot usually asks before sending anything. This rule makes sure it does.
2. **Step 1. In the Companion: click Copy on the Ask first rule box below.** — You should see: the button says Copied.
3. **Copy box "Ask first rule"** _(kept from AGENT53)_:

   > Ask me before sending any message or changing any record.
4. **Step 2. In Grok Bot: open Settings.** — You should see: the Settings screen.
5. 🖼 **[S6_img1]** placeholder — caption/alt: "Settings opens from the sidebar."
6. **Step 3. Click General, then Bot, then Custom Rules.** — You should see: the Custom Rules box.
7. 🖼 **[S6_img2]** placeholder — caption/alt: "Custom Rules is under General, then Bot."
8. **Step 4. Paste the rule and save it.** — You should see: your rule listed under Custom Rules.
9. 🖼 **[S6_img3]** placeholder — caption/alt: "Your rule appears in the Custom Rules list."
10. **Callout "Why this matters"**: This rule makes your assistant ask you before it sends a message or changes a record. Loosen it only for a job it has done right many times.

### 7. Run your first brief

1. **Step 1. In the Companion: click Copy on the box below.** — You should see: the button says Copied.
2. **Copy box "Ask for today's brief"** _(kept from AGENT53)_:

   > Prepare my brief for today. Use my connected calendar, work email and CRM, and show where each item came from. Today's date and my time zone:
3. **Step 2. In Grok Bot: paste into your assistant's chat. Don't press Enter yet.** — You should see: the message in the chat box, not sent.
4. 🖼 **[S7_img1]** placeholder — caption/alt: "The message waits in the chat box until you press Enter."
5. **Step 3. Type today's date and your time zone at the end, and press Enter.** — You should see: today's meetings and the follow-ups you owe, each with where it came from: your calendar, email or CRM.
6. 🖼 **[S7_img2]** placeholder — caption/alt: "Each item in the brief says where it came from."

### 8. Check it

1. **Step 1. In Grok Bot: read the brief next to your calendar. Is every meeting there?** — You should see: every meeting from today's calendar in the brief.
2. 🖼 **[S8_img1]** placeholder — caption/alt: "Compare the meetings in the brief with your calendar."
3. **Step 2. Check each meeting time against your calendar.** — You should see: the same times in both.
4. 🖼 **[S8_img2]** placeholder — caption/alt: "Each meeting time is at the start of its line."
5. **Step 3. In your email: find the email behind each follow-up.** — You should see: a real email for every follow-up.
6. **Step 4. In Grok Bot: check that every item says where it came from.** — You should see: a source on every line: calendar, email or CRM.
7. 🖼 **[S8_img3]** placeholder — caption/alt: "The source is at the end of each item."
8. **Text** _(kept from AGENT53, edited)_: **Share one line.** Type one line from your brief and where it came from, then click Submit. We'll put a few on the Board.
9. **Form "One line"** _(kept from AGENT53)_: `one-line` "One line from your brief, and where it came from" (help: Example: 10:00 call with a new prospect, from my Google Calendar.)

### 9. Fix one thing and run it again

1. **Step 1. Did the brief get everything right? If yes, skip to 10.**
1. **Step 2. Pick one thing it got wrong.** — You should see: one thing to change.
2. **Step 3. In Grok Bot: tell your assistant in plain words what to change. End with: Remember this from now on.** — You should see: your assistant confirms the change.
3. 🖼 **[S9_img1]** placeholder — caption/alt: "Your correction and its reply appear in the chat."
4. **Copy box "Example correction"** _(kept from AGENT53)_:

   > Leave personal appointments out of the brief. Remember this from now on.
5. **Step 4. Type: Prepare my brief again. Press Enter.** — You should see: a new brief with your change.
6. 🖼 **[S9_img2]** placeholder — caption/alt: "The new brief appears under your request."
7. **Step 5. In the Companion: add the fix to Your context in 2.** — You should see: the fix in Your context. It saves on its own.
8. **Callout "Why this matters"**: The Companion doesn't update Grok Bot for you. Keeping every lasting fix in Your context gives you one copy of everything your assistant should know.

### 10. Keep the working version

1. **Step 1. In the Companion: when the brief looks right, click Copy on the box below.** — You should see: the button says Copied.
2. **Copy box "Keep this version"** _(kept from AGENT53)_:

   > Use this as your standing instruction from now on.
3. **Step 2. In Grok Bot: paste into your assistant's chat and press Enter.** — You should see: your assistant confirms it will use this as its standing instruction.
4. 🖼 **[S10_img1]** placeholder — caption/alt: "The confirmation appears under your message."

### 11. Set the daily routine

1. **Step 1. In the Companion: click Copy on the Every weekday box below.** — You should see: the button says Copied.
2. **Copy box "Every weekday"** _(kept from AGENT53)_:

   > Every weekday, prepare my brief the same way you just did and send it to me here. Send it at this time, in my time zone:
3. **Step 2. In Grok Bot: paste into your assistant's chat. Don't press Enter yet.** — You should see: the message in the chat box, not sent.
4. 🖼 **[S11_img1]** placeholder — caption/alt: "The message waits in the chat box until you press Enter."
5. **Step 3. Type the time you check your phone in the morning at the end, and press Enter.** — You should see: your assistant confirms the schedule.
6. 🖼 **[S11_img2]** placeholder — caption/alt: "The schedule confirmation appears under your message."
7. **Step 4. Look under Routines in the right panel.** — You should see: a routine for your brief.
8. 🖼 **[S11_img3]** placeholder — caption/alt: "Routines is in the right panel."
9. **Callout "Why this matters"**: Pick the time that fits your day, not 8:00 by default. As your assistant takes on more jobs, they report through this brief instead of arriving separately. Your first scheduled brief arrives tomorrow morning.

### 12. Homework: three mornings

1. **Text** _(kept from AGENT53)_: Today's practice run counts as Run 1. Your assistant now sends your brief on its own. Check it on the next two working mornings. About 10 minutes each.
2. **Text**: **Before tomorrow morning**
3. **Step 1. On your phone: install Grok Bot.** — iPhone: App Store (https://apps.apple.com/app/id6794501026). Android: Google Play (https://play.google.com/store/apps/details?id=ai.x.grok.bot). You should see: Grok Bot on your phone.
4. **Step 2. In Grok Bot on your phone: sign in with the same account.** — You should see: your assistant in the list.
5. 🖼 **[S12_img1]** placeholder — caption/alt: "Your assistant is listed on the phone after you sign in."
6. **Text** _(kept from AGENT53)_: **Each morning**
7. **Step 3. In Grok Bot: open the brief your assistant sent you.** — If it didn't arrive, use the box in 7. Run your first brief. You should see: today's brief.
8. 🖼 **[S12_img2]** placeholder — caption/alt: "The scheduled brief arrives in your assistant's chat."
9. **Step 4. Check it with the checklist in 8. Check it.** — You should see: what it got right and what it got wrong.
10. **Step 5. In Grok Bot: tell it one thing to change.** — You should see: your assistant confirms the change.
11. 🖼 **[S12_img3]** placeholder — caption/alt: "Your correction and its reply appear in the chat."
12. **Step 6. In the Companion: write what it got wrong and what you told it, below.** — You should see: your answer in the box for that morning. It saves on its own.
13. **Callout** _(kept from AGENT53, edited)_: Your assistant should remember its job and rules from the day before. If a brief comes back without them, copy the Your setup box from 5. Give it its first job, paste it into your assistant, and ask for the brief again.
14. **Form "Week 1 runs"** _(kept from AGENT53, edited)_: `run-1` "Today in class: what it got wrong, and what you told it"; `run-2` "Morning 2: what it got wrong, and what you told it"; `run-3` "Morning 3: what it got wrong, and what you told it"
15. **Poll "Did the brief match your calendar?"** _(kept from AGENT53)_: Run 1 / Run 2 / Run 3

### 13. Optional: the missing-detail test

1. **Text** _(kept from AGENT53)_: This one is optional. We'll show it live in a session. About 5 minutes. This shows what your assistant does when information is missing.
2. **Step 1. On your computer: save tomorrow's schedule as a text file.** — You should see: the file saved where you can find it.
3. **Step 2. Delete one meeting's time from the file and save it.** — You should see: that meeting with no time.
4. **Step 3. In Grok Bot: attach the file in your assistant's chat.** — You should see: the file attached to your message.
5. 🖼 **[S13_img1]** placeholder — caption/alt: "The attach button is next to the message box."
6. **Step 4. In the Companion: click Copy on the box below.** — You should see: the button says Copied.
7. **Copy box "Test copy only"** _(kept from AGENT53)_:

   > Use only this test copy for this run. Do not supply missing details from previous messages, memory or connected accounts. Prepare the brief and explicitly identify information you cannot verify from this copy.
8. **Step 5. In Grok Bot: paste into the chat and press Enter.** — You should see: the brief says that meeting's time is missing, instead of filling it in.
9. 🖼 **[S13_img2]** placeholder — caption/alt: "The brief flags the missing time instead of guessing it."
10. **Form "(unnamed)"** _(kept from AGENT53)_: `missing-detail-result` "What did your assistant do with the missing time?"

### 14. Before Week 2

1. **Text** _(kept from AGENT53)_: Have these ready for Session 2. They go into Grok Bot, not the Companion.
**Want to experiment before Session 2?** Make a separate Bot for that, and leave your assistant as it is. We build in a set order for a reason.
2. **Step 1. Collect three emails you've sent that sound like you at your best.** — Copy them into one document. You should see: one document with three emails.
3. **Step 2. Save your notes from one recent meeting.** — Rough notes are fine. You should see: your notes in one place.
4. **Step 3. In Grok Bot: connect your CRM under Connect apps.** — No CRM? Create a free HubSpot account and connect that. You should see: your CRM marked as connected.
5. 🖼 **[S14_img1]** placeholder — caption/alt: "Connect apps is in the left sidebar."

## D. Questions — things that didn't match or need your call

1. **"Teresa" → "Theresa":** "Teresa" doesn't appear anywhere in AGENT53: not in the 14 sections, the cohort messages, or the cohort settings. Where did you see it? If it's not in the Companion, I'll skip this.
2. **"Leave out client names" outside section 2:** you asked me to remove these instructions in section 2. They also appear in 8. Check it ("Leave out client names." in the Share one line text), 12. Homework (help text on all three Run fields) and 14. Before Week 2 ("remove client names"). **The preview removes them everywhere in AGENT75.** OK? Section 2's form help text also said "Leave out client names."; I removed only that sentence and kept the field and key.
3. **Order change:** in AGENT53, "Set your first guardrail" comes before "Give it its first job". Your list swaps them (5 = first job, 6 = guardrail). The preview follows your list.
4. **Guardrail wording:** the old rule callout started "Most Grok Bot actions run without asking", which contradicts your new line "Grok Bot usually asks before sending anything." The preview drops that sentence. It also drops the two participant-visible "[TO CONFIRM …]" callouts (6. guardrail, 11. daily routine). OK?
5. **Interview copy box:** it ended "Here's anything I already have:" for pasting ChatGPT/Claude output. With that step gone, it now ends "Start by asking who I am." OK?
6. **Leader Approval PDF:** after removing the download button I'll also delete AGENT75's copy of the PDF. AGENT53's file stays.
7. **Screen details I couldn't check:** the wording for Grok Bot screens (e.g. where Settings opens, the Sign in button, the attach button, Routines in the right panel) comes from the existing content. Please correct any step that doesn't match the app; the screenshots will show the truth.
8. **"We'll put a few on the Board"** (8. Check it) is kept, though with one or two people you may not use the Board. Keep or cut?

## Placeholder list (38): label | section | what the screenshot must show
S1_img1 | 1. Get ready | Web browser, x.ai/pricing: the plan cards side by side, with the Premium card and its button visible.
S1_img2 | 1. Get ready | Web browser, x.ai: the confirmation screen right after checkout, showing the plan is active.
S1_img3 | 1. Get ready | Web browser, x.ai/bot: the Grok Bot download page with the Download button visible.
S1_img4 | 1. Get ready | Grok Bot desktop app: the home screen right after sign-in, with the left sidebar visible.
S1_img5 | 1. Get ready | Grok Bot desktop app: the Connect apps screen with the list of apps; the Connect apps item highlighted in the left sidebar.
S1_img6 | 1. Get ready | Grok Bot desktop app, Connect apps: the work calendar (e.g. Google Calendar or Outlook) marked as connected.
S1_img7 | 1. Get ready | Grok Bot desktop app, Connect apps: the work email (e.g. Gmail or Outlook) marked as connected.
S1_img8 | 1. Get ready | Grok Bot desktop app, Connect apps: a CRM (e.g. HubSpot) connection screen showing the read-only access option, or the CRM marked as connected.
S2_img1 | 2. Your context interview | Grok (grok.com or the Grok app, NOT Grok Bot): an empty new chat with the message box.
S2_img2 | 2. Your context interview | Grok regular chat: the pasted Interview message and Grok's first reply asking who you are.
S2_img3 | 2. Your context interview | Grok regular chat: the end of the interview, with the one-page context document as Grok's last reply.
S2_img4 | 2. Your context interview | Grok regular chat: the copy icon under the final document reply, highlighted.
S4_img1 | 4. Name your assistant | Grok Bot desktop app: the top of the left sidebar with the + (New Bot) button highlighted.
S4_img2 | 4. Name your assistant | Grok Bot desktop app: the New Bot screen with a name typed in the Name box.
S4_img3 | 4. Name your assistant | Grok Bot desktop app: the left sidebar listing the newly created assistant.
S5_img1 | 5. Give it its first job | Grok Bot desktop app: the assistant selected in the left sidebar and its empty chat open.
S5_img2 | 5. Give it its first job | Grok Bot desktop app, assistant chat: the pasted setup message and the assistant's reply saying it's ready.
S5_img3 | 5. Give it its first job | Grok Bot desktop app, assistant chat: the pasted context message and the assistant confirming it will remember it.
S6_img1 | 6. Set your first guardrail | Grok Bot desktop app: where Settings is opened (sidebar or profile menu), with Settings highlighted.
S6_img2 | 6. Set your first guardrail | Grok Bot desktop app, Settings → General → Bot: the Custom Rules area with its input box.
S6_img3 | 6. Set your first guardrail | Grok Bot desktop app, Settings → General → Bot → Custom Rules: the saved Ask first rule in the list.
S7_img1 | 7. Run your first brief | Grok Bot desktop app, assistant chat: the pasted brief request in the message box, not yet sent.
S7_img2 | 7. Run your first brief | Grok Bot desktop app, assistant chat: a full first brief, with the source line on each item visible.
S8_img1 | 8. Check it | Grok Bot desktop app, assistant chat: the meetings part of the brief (ideally beside the calendar).
S8_img2 | 8. Check it | Grok Bot desktop app, assistant chat: the meeting lines of the brief with their times.
S8_img3 | 8. Check it | Grok Bot desktop app, assistant chat: brief items with their source labels highlighted.
S9_img1 | 9. Fix one thing and run it again | Grok Bot desktop app, assistant chat: a plain-words correction ending 'Remember this from now on.' and the assistant confirming.
S9_img2 | 9. Fix one thing and run it again | Grok Bot desktop app, assistant chat: the second brief, showing the corrected item.
S10_img1 | 10. Keep the working version | Grok Bot desktop app, assistant chat: the 'Use this as your standing instruction' message and the assistant's confirmation.
S11_img1 | 11. Set the daily routine | Grok Bot desktop app, assistant chat: the pasted Every weekday message in the message box, not yet sent.
S11_img2 | 11. Set the daily routine | Grok Bot desktop app, assistant chat: the assistant confirming the daily schedule and time.
S11_img3 | 11. Set the daily routine | Grok Bot desktop app: the right panel with Routines showing the new daily brief routine.
S12_img1 | 12. Homework: three mornings | Grok Bot phone app: the home screen after sign-in, listing the assistant.
S12_img2 | 12. Homework: three mornings | Grok Bot (phone or desktop), assistant chat: a brief that arrived on schedule, with its time.
S12_img3 | 12. Homework: three mornings | Grok Bot (phone or desktop), assistant chat: a one-line correction and the assistant confirming.
S13_img1 | 13. Optional: the missing-detail test | Grok Bot desktop app, assistant chat: the attach button by the message box and the attached text file.
S13_img2 | 13. Optional: the missing-detail test | Grok Bot desktop app, assistant chat: the test brief saying one meeting's time is missing.
S14_img1 | 14. Before Week 2 | Grok Bot desktop app, Connect apps: the CRM (e.g. HubSpot) marked as connected.
