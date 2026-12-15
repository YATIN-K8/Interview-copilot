# Six-month Junior AI Engineer internship

**Human Interview recording script • two synthetic participants • target 5:20 of live conversation**

Tiya interviews Ravi Menon, a fictional 22-year-old recent graduate. Use Tiya’s configured voice and a distinct natural young-adult male synthetic voice. The company and its internship arrangements in this script are fictional. Begin recording before the greeting. Track the interview clock from Tiya’s first word to her goodbye. Reserve report generation and dashboard playback for the recording after the interview clock stops.

Create the session in **Human Interview** mode. Have Tiya and Ravi join the same Meet room as interviewer and candidate. Tiya leads the conversation. The copilot listens and offers suggestions in Tiya’s private panel as Ravi answers. Capture each set of suggestions arriving, the actual suggestion Tiya chooses, the quiet selection tick, and Ravi answering that question. Record the full room, including both participant tiles and the copilot panel.

## 0:00–1:20 · Welcome and background

**Tiya**  
Hi, Ravi! Can you hear me all right?

**Ravi**  
Yeah, perfectly. Hi, Tiya. Thanks for making the time.

**Tiya**  
Of course. How’s your morning been?

**Ravi**  
Pretty good. I went for a run early, which was probably the best thing I could’ve done for my nerves.

**Tiya**  
Glad you made it. We’re talking about the six-month AI engineering internship. Your own notes are fine. For the little exercise later, please keep answer assistants closed. Does that work?

**Ravi**  
Yep, that works.

**Tiya**  
Tell me a little about yourself. What were you into at college, and how did you end up here?

**Ravi**  
I’m Ravi. I’m twenty-two, and I finished my computer science degree in Pune this summer. In first year I thought I’d go into electronics. I spent Saturdays in the robotics club trying to figure out which thing I’d soldered backwards. Then a senior asked if I could help new students find the right lab manuals. They were scattered across five drives, so I made a little search page. It was the first thing I built that people actually came back to use. By final year I was running the club’s beginner sessions and testing the search tool for my dissertation. I liked watching someone try it and tell me what I’d got wrong. That’s a big reason I’m looking for an internship with a team.

## 1:20–2:35 · Project, ownership and first live follow-up

**Tiya**  
What did one of those students show you that you wouldn’t have found on your own?

**Ravi**  
A first-year asked how to reset the motor controller. The page gave her a clear answer with a link, so I thought we’d nailed it. She pointed at the photo. Wrong board. The two revisions had nearly identical names. My own test questions were mostly things like “Where’s the motor manual?”

**Tiya**  
What part of fixing that was yours?

**Ravi**  
I wrote the indexing script and the test runner. My teammate took photos and helped label the manuals. We tagged each document with its revision. I resisted adding a clarification step until I saw her almost follow the wrong reset procedure.

**Live selection 1**  
Select a freshly generated suggestion that follows this answer. Speak the actual question. The tick sounds on selection. Ravi answers the question he hears. Suggested branches, choose one only.

- **Testing or baseline** — “I kept thirty questions out of development and had the lab assistant mark the expected manual for each. The correct manual appeared first on twenty-one before the change and twenty-six afterwards. Five extra questions is encouraging, but it’s a small test.”
- **Clarification or friction** — “We asked for the revision only if both manuals scored closely. The student could tap a picture instead of typing a model number. Two volunteers still picked the wrong picture, so we added the sticker location under each photo.”

## 2:35–3:55 · Junior troubleshooting exercise and second live follow-up

**Tiya**  
Let’s try a small problem together. Tomorrow you add fifty new manuals. Search suddenly takes three seconds. You have one afternoon with a mentor. Where do you start?

**Ravi**  
I’d start with a query that used to be quick and time the search and the answer separately. Actually, sorry. I typed that last question into the answer assistant in my editor out of habit. It suggested caching embeddings. I’ve closed it. That was against what we agreed.

**Tiya**  
Thanks for telling me. Let’s leave that suggestion there. Tell me about a timing measurement you’ve actually made yourself.

**Private action**  
Save one confirmed flag for the synthetic candidate, citing the prior instruction and the admission. Preserve this exchange in the transcript. Keep the note private.

**Ravi**  
On the college project I put a timer around the document search and another around the whole request. The search itself took around a tenth of a second on my laptop. Most of the wait was after that. I nearly spent the afternoon changing the index, which would barely have moved the number the student cared about.

**Live selection 2**  
Select one new suggestion based on the most recent substantive answer. Speak its actual wording. Choose the matching response or answer naturally from the established facts.

- **Slow responses** — “I’d compare the same ten questions before and after, keep the machine and model fixed, and save the individual timings. An average could hide one student waiting ten seconds. I’d take the two slowest traces to my mentor.”
- **Correctness or trade-offs** — “I’d keep the expected manual beside each timing. If we got faster because we’d stopped checking the revision, that would be a pretty bad win. I’d show both columns to the lab assistant before changing the default.”

## 3:55–5:20 · Collaboration, candidate questions and close

**Tiya**  
Last one from me. Imagine your mentor has half an hour before a release and you still can’t reproduce one student’s error. What do you bring to them?

**Ravi**  
I’d bring the exact question, the board they picked, and both manuals. I once sent a senior an entire log file with “something’s wrong.” She asked which line I wanted her to look at. Now I try to come with the smallest example I have.

**Tiya**  
I appreciate that example. What would you like to know about us or the internship?

**Ravi**  
What does the first month actually look like? If I joined on Monday, would I be shadowing somebody, or would I have a small thing of my own pretty early?

**Tiya**  
A bit of both. In week one you’d pair with an engineer and sit in on a support call. Then you’d pick a user problem together. Your first thing might be ten test cases and a conversation with your mentor about what they catch.

**Ravi**  
I like that. And when six months are up, how do you decide whether someone’s ready to move into a junior role?

**Tiya**  
We look at a piece of work you owned, how you responded when it went sideways, and whether another engineer can maintain it. You get feedback at the midpoint so the final conversation doesn’t come as a surprise. Is there anything else you wanted to ask?

**Ravi**  
No, that covers what I was wondering. The support call in the first week sounds particularly good. Thanks, Tiya.

**Tiya**  
Thanks, Ravi. It was lovely hearing about the lab. Have a good rest of your day.

## Timing and verification

Aim to begin the closing exchange around 4:45. If running early, Ravi asks what a typical mentor review feels like and Tiya describes how an intern demos a failing test, proposes a change, and gets feedback. If running late, trim the mentor’s closing answer. Preserve the personal introduction and the candidate’s questions. Rehearse with the actual voices before starting a hosted session. Accept 5:00–6:00 measured from greeting through goodbye, including natural turn-taking. Use a single mouse click on Finish, reopen the saved report from the dashboard and show the actual base and adjusted scores. Report time belongs after the conversation. If a generated suggestion takes time, continue the interview naturally and select a relevant suggestion once available.
