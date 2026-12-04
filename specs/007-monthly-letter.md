# 007: The monthly letter

Status: done

## Problem

Savor helps a person notice moments as they happen. Looking back is half of savoring, but a timeline of single moments doesn't show what a month felt like. Once a month, Savor can write the person a short letter gathering what they kept: an LLM feature in the spirit of the compass, which helps them notice and never judges. Follows ADR 0007.

## Principles

- Opt-in. Off by default, explained in plain words before it's turned on.
- The letter stays close to the person's own words. It never judges, ranks, counts, advises or invents.
- No letter is not a failure. A quiet month simply has no letter, with no message about it.
- Only the month's moments (date, kind, words) are sent to the model. Never photos, email or ids.

## Behavior

### Turning it on

1. The Account screen, when signed in, shows "Monthly letter" with a switch, off by default.
2. Turning it on first shows a short explanation: once a month Savor writes a letter from that month's moments; to do this, the words, kinds and dates of those moments are sent to an AI model (Claude, through Amazon Bedrock in the EU); photos and account details are not; you can turn it off any time.
3. "Turn on" confirms. The phone's time zone is saved with the setting, so months follow the person's calendar.
4. Turning it off stops future letters. Existing letters stay.

### Writing letters

5. On the 1st of each month, the server writes a letter for each person who has it turned on and kept at least 3 moments (not deleted) in the previous calendar month, in their time zone.
6. A month's letter is written only once that month has ended in the person's time zone. At the 1st's run, a person behind Zurich (in Hawaii, say) may still be in the last day of the month; their letter is written on the 2nd.
7. Each person gets at most one letter per month. If writing fails, it's retried on the 2nd and 3rd; after that the month is skipped.
8. The letter is in the language of most of the month's moments (see Voice), up to 250 words and shorter for a quiet month, addressed to "you" (in Korean, with the subject left out), and signed "Savor".

### Reading letters

9. A third tab, "Letters", lists letters newest first by month ("October 2026").
10. Opening one shows the letter on a warm page in the serif type, like a letter. Text in single or double asterisks shows in italics, without them; nothing else of Markdown is read (#7).
11. Letters are cached on the phone and readable offline. They are fetched when the Letters tab opens and after each sync.
12. Without any letters, the tab says one quiet line: "At the start of each month, a letter from your moments will arrive here." If the setting is off, it adds where to turn it on.
13. Signed out, the tab explains that letters need an account.

## The letter's voice (prompt rules)

- Warm, simple, unhurried. Like a friend who was paying attention. No greeting: it begins with the month.
- In English, it speaks to the person as "you". In Korean, it doesn't address them at all (no 너, 너는, 당신 or 네가), which sounds translated: the subject is left out and the actions carry it, in plain past-tense narration ending in -다, such as "잠깐 멈춰서 숨을 골랐다" (after reading a Korean preview, 2026-12-04).
- Plain text: no Markdown, no asterisks or underscores for emphasis, no headings or lists (#7).
- In the language most of the month's moments are written in, with quoted phrases kept in their original language. The language is decided in code from the moments' scripts (`letters/language.ts`): each moment with words votes for the script most of its words are in, quoted phrases left out; Han words count as Japanese next to kana and as Korean next to Hangul. The script with most moments wins, a tie going to the most recent moment's. Hangul, kana and Han name Korean, Japanese and Chinese, and the request asks for that language ("Write my letter for November 2026, in Korean."). Latin and Cyrillic are shared by many languages, so the model chooses, as before. Other scripts decide nothing.
- Built from the moments' own words and details, with names, titles and places as written. It may place moments side by side by feeling or theme, without naming what they share or add up to, and retells each moment without adding to it. Each moment keeps its own time and place: two moments are never put in one scene or said to happen beside, during or because of each other unless a moment says so.
- Commas and full stops, no em or en dashes. A dash that slips through is turned into a comma in code before the checks, never refused: a run of dashes becomes one comma, none is left next to other punctuation or at the start or end of a line, and hyphens stay.
- Never: judgement, praise of productivity, verdicts on what matters or praise for showing up, commentary or history the moments don't give, counts or statistics, comparisons with other months, advice, goals, or anything not in the moments. Nor a summing-up of the month or of what its moments mean or share, guesses ("perhaps", "maybe", "seem") at what the person felt, learned or is going through, or one moment turned into a statement about their life or the people in it (after reading a preview, 2026-12-04).
- Moments are passed to the model as data inside clear delimiters, with an instruction to treat their content only as material for the letter.
- After the moments, the request repeats the rules most often broken, where the model reads them just before writing: retell, add nothing, no meaning, lesson or general statement, no guesses, each moment in its own time and place; for a Korean month, also leave the subject out (after reading previews, 2026-12-04).
- A letter that fails basic checks (empty, under the language's minimum or over 350 words, counted with `Intl.Segmenter` so Japanese and Chinese, written without spaces, count their words too, contains the delimiter text, or mostly in another script than the moments' language) is not saved and counts as a failure.
- The minimum is 80 words, 50 for a Korean month and 65 for a Chinese one. One letter translated into each language had 0.61 times the English words in Korean (particles and endings attach to the word, and the subject is left out) and 0.82 in Chinese (the counter merges characters); Japanese had 1.12 (the counter splits off particles), so it keeps 80. The maximum stays at 350 for all: the prompt's "up to 250 words" taken literally in Korean is long but normal, and the maximum only catches a runaway letter (found when a faithful Korean preview was refused as too short, 2026-12-04).
- A quiet month gets a short letter. The prompt asks for up to 250 words and never to stretch a letter with anything the moments don't say, and the minimum drops to 70% of the moments' own words (quoted ones included, rounded up) when that's lower, but never below a floor: 30 words, 20 for Korean and 25 for Chinese, which a refusal written as prose, about 20–30 English words, wouldn't pass. Why 70%: an honest Korean letter from seven short moments of 68 words is about 60 words, so about 0.9 of the moments; 0.7 leaves room for a tighter retelling. For example, those seven moments need 48 words, three short Korean moments 20, and a full month keeps the language's minimum. Padding itself isn't checked; only the prompt discourages it.

## Server

Data (Postgres, new migration):

- `letter_settings`: `user_id` primary key, `enabled` boolean, `time_zone` text (IANA), `updated_at`.
- `letters`: `id` uuid, `user_id`, `month` text (`YYYY-MM`), `body` text, `model` text, `input_tokens`, `output_tokens`, `created_at`. Unique on (`user_id`, `month`).

API (protected):

- `letters.getSettings()` → `{ enabled, timeZone }`
- `letters.setSettings({ enabled, timeZone })` (time zone validated as IANA)
- `letters.list()` → the caller's letters, newest first

Letter job:

- A second Lambda, `savor-letters`, from the same image with a different handler. Timeout 5 minutes.
- EventBridge Scheduler at 08:00 Europe/Zurich on days 1, 2 and 3 of each month.
- The month is the one before the run date in Europe/Zurich, or one passed in the event for a manual run.
- For each enabled user without a letter for that month, once it has ended in their time zone: load that month's moments (by the user's time zone), skip if fewer than 3, write the letter through `LetterWriter`, check it, save it.
- One user's failure is logged and doesn't stop the others. Saving relies on the unique constraint, so a rerun never duplicates.
- Caps: at most 150 moments per letter (the most recent), each moment's text cut at 1000 characters, `max_tokens` 1200, as a letter in Korean, Japanese or Chinese takes more tokens than in English.
- Logs record user count, letters written, skips, failures and token totals, never moment text or letter bodies.

Infrastructure (Terraform, `infra/app`):

- The letters Lambda and its log group (14 days).
- Its IAM role: logs, the database secret, and `bedrock:InvokeModel` on the chosen inference profile and its models only.
- The schedule and its role, allowed to invoke only the letters Lambda.
- Model id as a variable.
- The deploy role may update the letters function's code too.

## Phone

- Letters tab and letter screen, with the empty and signed-out states above.
- Monthly letter switch and explanation on the Account screen.
- A `letters` table in SQLite as a read-only cache (id, month, body, created_at), replaced from `letters.list`, and cleared on sign-out so another account never sees it.

## Development tools

- `pnpm --filter @savor/api letter-preview --month YYYY-MM`: writes a letter for the smoke user's moments (or a JSON file of sample moments) through the real model and prints it, without saving. For tuning the prompt by reading real output. Run by the developer with their own AWS credentials.

## Acceptance criteria

Opt-in

- [x] Given I'm signed in, the Account screen shows the monthly letter switch, off. Verified: monthly-letter-setting tests (off when signed in, hidden until known, not offered signed out); `letters.getSettings` test; manual run on a simulator and an iPhone.
- [x] Given I turn it on, I see the explanation first, and only "Turn on" enables it, saving my time zone. Verified: monthly-letter-setting tests (explains first, Turn on saves the phone's time zone, Not now changes nothing, no time zone changes nothing); `letters.setSettings` test; manual run on a simulator and an iPhone.
- [x] Given I turn it off, no new letters are written, and existing ones stay. Verified: job test "writes no letter when letters are off"; `letters.list` test "keeps the letters after letters are turned off", which fails when turning letters off deletes them; monthly-letter-setting test turning letters off at once.

Writing

- [x] Given letters on, and 3 or more moments last month in my time zone, then the job writes exactly one letter for that month. Verified: job test "writes exactly one letter for a month with 3 moments"; manual invoke for 2026-10 on 2026-11-04 wrote the letter that arrived on the phone.
- [x] Given fewer than 3 moments, or letters off, then no letter is written and nothing is shown about it. Verified: job tests (fewer than 3 moments; letters off or never on); Letters tab tests (one quiet line, never counts letters or moments).
- [x] Given moments near midnight at a month boundary, they're counted in the month of my time zone. Verified: job test "counts moments near midnight in the month of the person's time zone".
- [x] Given the month hasn't ended yet in my time zone when the job runs, then no letter is written until a later run. Verified: job test "waits until the month has ended in the person's time zone".
- [x] Given the job runs again (day 2 or 3, or a manual rerun), then no second letter is written. Verified: job test "never writes a second letter for the same month"; the unique (user, month) constraint test.
- [x] Given writing fails for one user, then other users still get theirs, and the failed one is retried on the next run. Verified: job test with one thrown error and one failed check among three users; both are written on the next run.
- [x] Given deleted moments, they're never sent to the model. Verified: job test "never sends deleted moments, other months' or other people's"; mutation check below.
- [x] The model receives only dates, kinds and words of that user's moments for that month: checked by a test on the exact request built. Verified: prompt tests (the exact request for each model; only date, kind and words, with ids, email and photo names absent); job test on what the writer receives.
- [x] A letter outside the checks (empty, too short or long, contains the delimiters, in the wrong language) is not saved. Verified: `checkLetter` tests for each reason (malformed, refusal, truncated, stopped, empty, too short, too long, delimiter, wrong language); job test that a failed check stores nothing.
- [x] Given a month whose moments are mostly in Korean, Japanese or Chinese, then the request asks for that language, and a letter mostly in another script isn't saved. Verified: language tests (scripts, quoted phrases, votes by moment, ties); prompt tests on the request and on `wrong_language`; bedrock-writer test refusing an English reply for Korean moments.
- [x] Given a letter with em or en dashes, then each becomes a comma before it's checked and saved, with no doubled punctuation or spaces, and hyphens left alone. Verified: `checkLetter` dash tests.
- [x] Given a quiet month, then a short letter of at least 70% of the moments' own words is saved, never fewer than the floor (30, Korean 20, Chinese 25), and a full month keeps the language's minimum. Verified: prompt tests for `minLetterWords` and `checkLetter`; bedrock-writer test accepting a 35-word letter for one short moment.
- [x] Logs contain no moment text and no letter body. Verified: job test "logs counts and token totals, never a moment's words or a letter"; failures log the error's name only.

Reading

- [x] Given letters, the Letters tab lists them newest first, and each opens as a letter. Verified: Letters tab and letter screen tests; letters-store and `letters.list` ordering tests; manual run on a simulator and an iPhone.
- [x] Given no connection, previously fetched letters still open. Verified: Letters tab test without a connection; provider test keeping letters when the server can't be reached. Manual run on 2026-11-05: with the app already loaded and Wi-Fi off, the Letters tab and a letter opened from the cache. A cold start offline can't be tried with a development build, which loads its JavaScript from the dev server; recheck it with the TestFlight build.
- [x] Given no letters, or signed out, the tab shows its quiet line. Verified: Letters tab tests (no letters, letters off, signed out).
- [x] Given I sign out, the cached letters are removed from the phone. Verified: provider tests (removed on sign-out, including a fetch in flight at sign-out); letters-store test.
- [x] User B can never get user A's letters or settings. Verified: `letters.list` and `letters.setSettings` tests for other users; all three procedures refuse calls without a signed-in user.

Security and infrastructure

- [x] The letters Lambda can invoke only the configured model, and the API Lambda can't invoke Bedrock at all. Verified: IAM policy simulator on 2026-11-04 (README checks, now in docs/operations.md): the EU profile and its model through the profile allowed; the model directly, the global profile, and the API role denied.
- [x] The schedule can invoke only the letters Lambda. Verified: policy review; the schedule role's only statement is `lambda:InvokeFunction` on the letters function's ARN (`infra/app/letters.tf`). Not simulated.
- [x] Terraform fmt and validate pass; plan shows no changes after apply. Verified: fmt and validate in CI on every push; `terraform plan` on `infra/app` showed no changes on 2026-11-05.

Quality

- [x] Job tests on Postgres with a fake `LetterWriter`: thresholds, time zones, idempotency, failures, caps. Verified: `apps/api/src/letters/job.test.ts`.
- [x] The prompt is built by a pure function, tested for its rules and for the data it includes and leaves out. Verified: `apps/api/src/letters/prompt.test.ts`.
- [x] Mutation check: removing the user filter or the deleted-moment filter in the job's query makes a test fail. Verified: removing the user, deleted, month start or month end filter each failed a job test; so did removing the user filter in `letters.list` and the provider's in-flight guard.
- [x] `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` pass locally and in CI, and the iOS export passes. Verified: each commit checked on its own locally, iOS export included; CI on every push.

Manual

- [x] Run `letter-preview` on real moments, read the letter, and adjust the prompt until it sounds right. Verified: three runs on sample moments with Haiku 4.5; the prompt was adjusted twice (no greeting, names as written, no verdicts; no commentary or repeated phrases). Real moments were read in the letter on the iPhone. Reread after switching to Sonnet 5.5.
- [x] Invoke the letters Lambda once by hand for the previous month and see the letter arrive in the Letters tab on a simulator. Verified: invoked for 2026-10 on 2026-11-04 with seeded moments for the smoke user; the letter arrived on a simulator, and later on an iPhone.
- [x] Run `letter-preview` on Korean sample moments and read the letter in Korean, with quoted English kept in English. Verified: preview of seven Korean sample moments for 2026-11, read on 2026-12-04.

## Out of scope

- Telling apart languages that share a script, such as English and French, in code (someday)
- Push notifications when a letter arrives
- Deleting or regenerating a letter
- Photos in letters
- Letters for periods other than a calendar month

## Open questions

- None once ADR 0007 is accepted. If Bedrock can't be used, the plan switches to the Anthropic API with a key in Secrets Manager, set by the developer outside Terraform so it never lands in state, and stops to confirm first.
