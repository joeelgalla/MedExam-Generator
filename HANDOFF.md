# Handoff

## 2026-12-18 - Priority review and remaining questions

After a priority attempt, Exams shows its review and a separate new-question count for each contributing exam. The new-only buttons use stable item IDs across submitted attempts and checked one-at-a-time answers. Mixed practice still repeats misses, flags and linked material. A smaller empty selection fully covered by a completed run is set aside when switching, preserving its snapshot. No migration or account edit is needed.

Checked with synthetic attempts and isolated browser sessions using intercepted account calls at phone and desktop widths. Verified both selection lists, review, save and resume. The existing exams and histories remain separate.

## 2026-12-17 - Review files on imported projects

An imported project has a new ID. Its tags travel with the exam, while server originals and PDFs belong to the owner. A separate original wording file can be selected in Exams or after checking a question. It is scoped to the current project and account on this browser. A second device needs its own import. Keep these files out of source control.

If the viewer fails, check the project index, the part transfer and the renderer separately. The new-tab link uses verified PDF bytes. Pages with external references only offer manual browsing. Browser checks used intercepted requests with real document bytes at narrow and desktop widths, including a blocked renderer and failed transfers.

## 2026-12-17 - Direct exam resumption

A project URL can specify the active attempt with resume. When testing a stale device copy, verify that only the chosen attempt opens and that navigation to overview or review clears the parameter. Existing owner checks and recovery still apply.

## 2026-12-17 - Overlapping progress saves

Test Next and Pause during a slow checked-answer save. The next write may reuse the successful version only if it descends from the exact local snapshot that was committed. When a merge has added answers, flags, or content elsewhere, preserve the full conflict check.

## 2026-12-17 - Local project reload

Device-only projects can load while the auth client reports an empty initial session. Keep that read independent of sign-in state and verify an imported exam survives page reload with no account.

## 2026-12-17 - Recovery during sync outages

Apply supabase/save_exam_progress.sql on existing installations before rollout. The server checks owner, attempt and version. Keep the full merge for conflicts or changes beyond progress. Do not treat a background cloud read as the baseline of an older device copy. The project link opens the signed-in owner’s cached copy first. Test interrupted reload and same-attempt conflicts after future edits.

## 2026-12-17 - Priority practice

Only personal exams with studyPriority participate. Keep source labels and numeric ranks keyed by stable item ID on the saved exam. Original text stays in the owner-only review table. Ranks 1 through 3 form the recent selection. Paused and completed mixed sessions use a separate attempt ID and frozen order. Leave all saved exams, previous answer keys, notes and scores intact. Verify links, attachments, save, reload, resumption, and the transition from a partially completed regular exam when changing this flow.

## 2026-12-17 - Exam attachments and portable figures

Exam-level attachments are visible before checking answers. Portable images belong to the imported project and are verified by SHA-256 at display. Keep the private originals directory and user histories separate. A resumed one-at-a-time attempt may compare wording via the saved item ID, with grading and order still bound to its own question snapshot.

## 2026-12-17 - Shared passages in feedback

Private review excerpts can include alsoFor, an array of other stable item IDs using that passage. During one-at-a-time review, the passage stays behind a spoiler warning if any of those items remain unlocked. Use the related- prefix for linked questions involving different patients. Ordinary case IDs still use the shared case label.

## 2026-12-17 - Long saved exams

Large saved papers and backups support 500 questions and up to two minutes per item at that maximum. Generation limits remain unchanged. For a consolidation, keep stable metadata item IDs, number questions sequentially, and preserve previous attempt snapshots. Retire the replaced cards with a higher revision so they stay hidden on sync.

## 2026-12-17 - Answer feedback and original wording

Apply the review_originals migration before adding private source notes. The owner can expand Original wording & sources on a checked question or in review. These notes live outside project data, shares, exports and AI requests. In One at a time, related parts lock together before feedback appears. Resume uses the saved attempt.

## 2026-12-17 - Personal source exams

Run the question_figures migration before using private image questions. The project owner can read a PNG or JPEG by digest while signed in. The import format carries the digest only. A backup restored to another project needs its own figure records. Tutor and source checking receive only the question text. Project sharing and new generation prompts exclude personal source questions.

For multiple responses use sorted option letters and an exact set. For typed questions use a key and optional alternatives. Set requiredEntries for a list of distinct answers. The app reports literal matches and invites students to check equivalent wording.

## 2026-12-16 - Tutor refresh recovery

Tutor drafts and chat messages stay in session storage scoped to the account, project, submitted attempt and item. Results and Progress share the same session. Clear sessions on sign-out and keep this state out of cloud projects, reports and exports.

The optional worker at `/tutor/replies.js` sends one explicit tutor request and can reconnect a refreshed tab to a pending reply by ID. It has no fetch interception or disk cache. A missing reply always requires manual retry. Test reload while waiting with a separate draft, with and without a worker. Test rendering with a failed Markdown chunk too. Use simulated responses so testing does not submit real materials.

## 2026-12-16 - Model selection and cited pages

The only generation models are Gemini 4 Neon and Hydrogen. Writing uses the writer setting. Chat and source analysis use the tutor setting. Both default to Neon. A model-specific access error can switch once to Hydrogen with the same credentials and remaining time. Keep OCR, transcription and the separate blind check on Hydrogen. The earlier single-model routing is superseded. Availability of one Google product or key does not establish access for another service account.

Passages are preselected outside the client. Review each cited page individually when building an index. Preserve existing hand-selected boxes. A document-wide score threshold can discard a second page that explains a different part of the case. Leave a reference unmarked if no relevant passage can be identified. The reader groups those under Reference only. Matched source quotations remain a separate, exact-text feature.

Type checking, 143 automated tests and a production build passed. Desktop and mobile-width Chromium checks used isolated account data, including a three-page example, a mixed reference and a simulated tutor reply. No live inference or physical phone test.

## 2026-12-16 - Review PDFs and tutor

The reader loads a private, read-only document index on entering review for a compatible course project. The SQL for new installations is in `supabase/migration.sql`. Provision the directory and ordered parts together, outside Git. A document's bytes are checked against its SHA-256 before rendering. A failed network request retains completed parts in memory for Retry. The browser releases that cache on leaving the project or signing out. The originals stay outside the project JSON, sharing, exports and AI payloads.

Question references are preselected navigation aids. AI source checks use a separate exact-text search on the quoted pages. Tables, image text and multi-column layouts can prevent an exact match. Keep the unmarked page available in those cases. Both server and PDF locator use `lib/quoteBoundary.ts`. Preserve that check when changing how text is normalized.

Tutor chat and source analysis use medium thinking. Source analysis sends structured evidence alongside a compatibility text field. The client renders evidence as plain text, and formats assistant replies separately. Keep chat transient. Errors and incomplete generations stay out of the next turn.

Checked with 141 tests, type checking, a production build, and isolated Chromium at 390 and 1240 px against a simulated account. Verified a review link to a specific question, passage navigation, continuous browsing, zoom, exact quote placement, formatted replies and retry. AI responses were simulated. No live inference or physical phone test.

## 2026-12-16 - Reopening individual submissions

The exam library opens the latest linked submission on a completed card. Previous attempts opens a specific submission, including old attempts with no confident match to a bank. Links use the existing project query parameter and a review parameter containing the attempt ID. A signed-in user still needs access to the project. Selecting a review only changes navigation. Do not pass its display copy to persistence.

Checks used an isolated account fixture, intercepted tutor responses and local Chromium at 390 and 1200 px. Refresh after submission now stays on the results page. Choose Back to exams before checking library actions in a tab handoff test. No live inference was requested.

## 2026-12-16 - Project ownership and case review

In a second pass, keeping a legacy client open exposed a handoff where an old queued observer could get the Web Lock ahead of the requesting tab. The requester now repeats the cooperative save request while it is actually queued. Verified one legacy plus two current Chromium tabs, the new owner could retake the exam. Mock account tests used a synthetic account, no external AI calls.

After a tab takes control, observers now check availability without waiting in the lock queue. An explicit handoff still waits for a successful save. An owner refresh gets a short session-scoped recovery marker. Tested using three isolated Chromium tabs including a completed exam and a reload. Check all tabs are using this version when investigating old clients.

Signed-in owners can reach both tutor controls in submitted and historical review even when Gemini is off. Requests remain opt-in. A text-only source pack attaches through Find supporting passages. Matching excerpts are readable locally even with AI disabled. Tutor chat can use general knowledge when no course files match. Browser checks used stubbed AI callbacks, no live paid model request. Completed review displays current explanations for exact matches without changing the snapshot. A different stem, options or key keeps the old explanation.

## 2026-12-15 - Reference tables and worked comparisons

CaseText preserves the line breaks in text cases. The optional grouped table uses a separate paragraph with a caption ending in " at " followed by slash-separated column names, then groups of named numeric rows. Each cell can be marked independently. Written examples can now specify a second pair of bars for the final step on the same scale. The isolated desktop and phone checks included the grid, step change, return and restart. All 115 tests, type check and build passed.

## 2026-12-15 - Post-submit teaching

The shared renderer is in components/WrittenLesson.tsx. Source decks and teaching content stay out of this repository. services/writtenLesson.ts reads optional labelled paragraphs in the existing explanation field, with the shared topic sheet and worked example on question one. Plain text remains readable on older clients. tests/writtenLesson.test.ts has a synthetic example. The guided view lives on the main project page. In Progress the sheet belongs to the original attempt. A local browser check used synthetic data at 390 and 1280 pixels, including a flagged correct answer, a blank and an incorrect answer. Type checking, 115 tests and the production build passed.

## 2026-11-09 - Fixes from the Fable 5.2 audit (deployed)

Joe: "if you spotted an issue, then fix it". From `Fable full audit.md` (Clerkship review folder, 2026-11-09):
- **Changed sets no longer count as done.** `changedSinceAttempt` (`services/examStatus.ts`) compares each saved question's stem, lead-in, options and key with the copy stored in the attempt (explanation-only edits ignored). If more than half are new or rewritten, the card shows "Changed since your N/M", a blue Start button and "X of Y questions new or rewritten", and it leaves the "done" count. On Joe's data: Set 3 (17/20 changed) and Set 10 (5/9) flip; Sets 11 and 12 (0 changed) stay done (SQL check, same rule).
- **Phone exam screen:** the pinned timer bar is one line on small screens; the reminder sentence shows from `sm` up. The floating Feedback button is hidden on phones inside the workspace (it covered question text and cross-out buttons).
- **Results:** an unanswered question now reads "Unanswered: no answer chosen" in amber, not red. The header reads "Results: {set}". Both finish buttons say "Finish exam".
- **Reports:** `reportItemId` is now `{examId}:{itemId}`, so a report on a Set 11 copy no longer overwrites the original's row; re-reporting clears `resolution_note`. Both tables were empty, so no data migration.
- **Docs:** README and AGENTS model lines now match the code (`gemini-3.8-flash` for both variables); "Preserve the Flash/Pro split" and "read CHANGES.md first" removed.
- **CI:** `.github/workflows/ci.yml` runs typecheck, tests and build on every push (Vercel deploys independently).

Not changed, by decision: the AI spending cap and closing open sign-up (server/auth changes that could cut Joe off from the tutor the night before the exam; first thing after it), Progress counting repeated questions per attempt (each answer is a real data point), the Progress layout rewrite, and the task tags Joe asked for on 8 Nov. 113/113 tests, typecheck and build pass. Data fixes made the same hour are in the Clerkship Psychiatry handoff (S6Q12, S7Q5 and S10Q2 explanations corrected to the course rule).

## 2026-11-09 - Notes on flagged questions (deployed)

Joe asked to add a comment when flagging, "so I know and remember why I flagged something". When a question is flagged during an exam, a quiet "Add note" button (orange, beside Flagged) opens a popover anchored to the question header ("Why did you flag this?"); saving shows a "Why you flagged it: …" line at the top of the question, on the results page and in the Progress review row for that attempt. A blank note deletes it. Notes are private (not for Claude review; that is `question_reports`).

Storage is a new `flag_notes` table (one row per user, project, attempt and question; note 1 to 1,000 characters), outside the `projects` JSONB, with the same RLS pattern as `question_reports` (own rows only, `anon` revoked). Keyed by `attempt_id`, which `beginProjectExam` sets at start and the finished attempt keeps. Rolled-back test as Joe's account: upsert, delete, spoofed `user_id` rejected (42501), empty note rejected (23514). Migration `create_flag_notes` applied. Code: `services/flagNotes.ts`, `services/flagNoteStore.ts` (only `App.tsx` imports it), `components/FlagNotes.tsx`; `App.tsx` wraps the workspace in `FlagNoteScope` with the same signed-in-owner condition as reports. 112/112 tests (2 new), typecheck and build pass; browser-checked in exam, results and Progress views and at 375px.

## 2026-11-09 - Quieter exam-screen annotation controls (deployed, b31a91e)

Joe said the exam screen was too busy and approved a before/after preview. Presentational only, in `components/QuestionCard.tsx`: smaller tool buttons; the how-to line renders only while a tool is on (an `sr-only` status region stays for screen readers, and the highlight-removal tip moved into the Highlight tooltip); "Clear marks" renders only when something is marked; per-answer cross-out buttons lose their borders (slate-400, darker on hover or when crossed). Browser check: hint appears with a tool on, Clear marks appears after a cross-out and disappears after clearing, no console errors. 110/110 tests, typecheck and build pass. GitHub deployment 7663967820 success; live `privatePractice-4bXv-eej.js` matches the local build and no longer contains the always-on hint.

## 2026-11-09 - Report button during exams (deployed, 15ca978)

Joe looked for "Report a problem" mid-exam and asked for it there. A quiet "Report" text button now sits beside Flag in the question header during a running exam; it opens the same optional comment box as a popover anchored to the header (`relative` on the header row), so it spans the card on phones and is a 22rem box at the right on desktop. Reports from the exam store `where_reported = 'exam'` (migration `question_reports_allow_exam` widened the check constraint; `supabase/migration.sql` updated). The popover text says the report does not change the answer or score. No global key handlers exist, so typing a comment cannot select an answer. 110/110 tests (the exam case now expects the button), typecheck and build pass; checked in a browser at desktop and 375px with no console errors. GitHub deployment 7663665340 success; the live shared chunk `privatePractice-D4MTj56I.js` matches the local build.

## 2026-11-09 - Report a problem with a question (deployed, 09b4b57)

Joe asked for a way to mark a question for Claude to review, with an optional comment. After submitting (results page) and in Progress review rows, a "Report a problem" pill sits beside "Ask the AI Tutor"; it opens an optional comment box with "Mark for review", then shows "Marked for review" (tap again to edit the comment or remove the mark). Not shown during a running exam (Flag covers that) or on the standalone practice page (no account).

Storage is a new `question_reports` table, deliberately outside the `projects` JSONB so reports never enter the sync merge. Each row keeps project, item, exam ID and title, attempt, question number, where it was reported, the learner's chosen option, the comment (max 2,000 characters) and a short snapshot (lead-in, first 300 characters of the stem, key), plus `status` (open/resolved/dismissed) and `resolution_note`. RLS: each authenticated account can select/insert/update/delete only its own rows; `anon` has no grants; one row per (user, project, item), so re-reporting updates it. The SQL is appended to `supabase/migration.sql`. A rolled-back test as Joe's account confirmed upsert, delete, spoofed `user_id` rejected (42501) and no visibility of another account's rows. Joe approved: migration `create_question_reports` applied 2026-11-09 ~1:49 PM EST (RLS on, 4 policies, `anon` select false, 0 rows); the REST API returns 42501 for `anon` on this table (so it is in the schema cache). `main` fast-forwarded to 09b4b57 and pushed at 1:50 PM after rerunning checks. An insert from a real signed-in session is not yet observed; Joe was asked to report one test question.

Code: `services/questionReports.ts` (pure row builder), `services/questionReportStore.ts` (Supabase calls; only `App.tsx` imports it, so the practice page never loads the database client; build checked), `components/QuestionReports.tsx` (provider, scope and button). `App.tsx` wraps the workspace in the provider only when the signed-in account owns the project. 110/110 tests (2 new), typecheck and build pass. This changes `privatePractice-*.js`; it is statically modulepreloaded, so open tabs keep their copy, but reload between sets.

Reading reports (Claude, via the Supabase connector, which bypasses RLS): `select created_at, exam_title, question_id, item_id, where_reported, selected_option, question_snapshot->>'correctAnswer' as key, comment from question_reports where status = 'open' order by created_at;` then fix the bank item and set `status = 'resolved'` with a `resolution_note`. Signed-in classmates' reports land in the same table under their own `user_id`; filter by `user_id` when only Joe's matter.

## 2026-11-09 - Current exam names on headers and resume buttons; Progress checked (3ffe760)

Attempts copy the exam title when they start, so after a set is renamed its old name stayed on the results header (`App.tsx`), the in-progress banner and the "Resume …" buttons. These now prefer the saved exam's current title and fall back to the copy. Done for Joe's request to fix confusing set names; the private data rename itself (titles plus a `contentRevision` bump, so `mergeBanks` keeps the cloud copy instead of throwing "Conflicting exam") is recorded in the Clerkship Psychiatry handoff, not here. A simulated old tab merging with the renamed cloud copy keeps the new names with no conflict, whether its `lastModified` is older or newer.

Progress check, requested by Joe: the Progress tab (objective coverage plus `AnalyticsDashboard`) rendered from 3c0b963 and from this commit, with his four real attempts, gives identical text (431 lines, no differences). In a browser, Exams → "Review answers and progress", Review Questions (11/10/4/59), an expanded question with "Sources & objectives" and "Ask the AI Tutor", and a generated-set question (week 0, no page numbers) all work with no console errors. 108/108 tests, typecheck and build pass; `privatePractice-BTx81gxQ.js` is unchanged. Rollback: revert 3ffe760 on `main`.

## 2026-11-09 - Exam list shows which sets are done (deployed, 165a1f5)

Joe could not tell which saved exams he had finished: every card said "Retake exam" with an "N seen before" chip. Cause: a finished attempt (`ExamAttempt`) does not record the saved exam it came from, so since a324ae9 (2026-09-29) the card inferred status from question overlap. That worked while each set had its own questions; newer sets reuse bank questions, so any overlap made every card look taken. Presentational fix, no data writes: `services/examStatus.ts` links each finished attempt to the saved exam it matches by question IDs (at least 80% of the attempt and half of the exam, unique best Jaccard; the active exam's own attempt ID wins; ties stay unlinked). Cards show a green "Done · score" chip and a quieter "Retake exam" button; sets not taken keep the blue "Start exam", with the overlap count moved into the meta line; a done set that gained questions shows "N not yet seen". The heading shows "N of M done" and Previous attempts name the set. Unfinished attempts count only when they have answers ("Unfinished · N answered").

Typecheck, 108/108 tests (4 new) and build pass. The review chunk `privatePractice-BTx81gxQ.js` is unchanged; only `main-*.js` changes. A local preview with Joe's real exam list (titles and question IDs only, kept outside this repo) reproduces the live "seen before" counts and marks 4 of 12 done. Post-exam follow-up: record `examId` on new attempts in the submit path (`services/projectWorkflow.ts`, plus the import and merge validators) so status stops depending on matching. Joe approved; `main` fast-forwarded to 165a1f5 and pushed at 12:16 EST after rerunning checks. GitHub deployment 7661289210 (Production) success; the live `main-*.js` contains the new strings and the live index still references `privatePractice-BTx81gxQ.js`. Rollback: revert 165a1f5 on `main`.

## 2026-11-09 - Compact answer review (deployed, 1c2ec37)

Joe reported the post-submit review page had become a wall of text. Since 2026-10-01 each reviewed question showed the explanation plus one "Passage from the study material" row per quote, an always-visible metadata block (task sampled, LOs, primary objective and every source title/page again), a "Find supporting passages" button and an always-open tutor chat. Presentational change only, no data or AI changes: sources, objectives and the author's note now sit in one closed "Sources & objectives (N)" disclosure (each source listed once: passages grouped by document, then link-only references); the tutor chat opens from an "Ask the AI Tutor" button beside "Find supporting passages" and keeps its conversation when closed; "Ask about this" on selected text opens the chat pre-filled. Same treatment in Progress review rows. The header no longer repeats the cluster when a question has no week. `SourcePassages.tsx` replaced by `ReviewSources.tsx` (added to the practice Tailwind content list).

Typecheck, 104/104 tests (one new) and build pass. Local preview with a private Set 10 fixture (kept outside this repo): full results page 14,137 px to 9,409 px at 1100 px width; select-to-ask, close/reopen, deep dive and Progress review rows checked in a browser. Joe approved the preview. `main` was fast-forwarded from 3c0b963 to 1c2ec37 and pushed at 2026-11-09 11:48 EST; tests, typecheck and build were rerun on `main` first. GitHub deployment 7660664613 (Production) reports success, and the live `privatePractice-BTx81gxQ.js` chunk has the same name as the local build and contains the new controls. Not yet checked in a signed-in live session. Rollback: revert 1c2ec37 on `main` and push (about 2 minutes), or promote the previous deployment in the Vercel dashboard.

## 2026-11-08 - Upgraded question generation default to Gemini 3.8 Flash to prevent 20-question 504 timeouts

A live 20-question Hard Psychiatry generation attempt (`654,035` characters / `142,658` prompt tokens + `14,062` output tokens) authenticated on Vertex AI (`ai-assistant-cli-490505`) but timed out at 167s (`504 DEADLINE_EXCEEDED`) on `gemini-3.1-pro-preview` during the writer pass (`httpOptions.timeout: 170000`). Upgraded `DEFAULT_QUESTION_MODEL` in `lib/server/geminiClient.ts` to `gemini-3.8-flash` (overridable via `GEMINI_QUESTION_MODEL`), raised the writer timeout in `api/generate.ts` to `210000` (210s), and added explicit `504 DEADLINE_EXCEEDED` classification in `lib/server/generationError.ts`. On the exact 654k-character 20-question Psychiatry prompt, `gemini-3.8-flash` (`ThinkingLevel.MEDIUM`) completed the 20-question writer pass in 87.2s and the 6-batch blind verifier pass in 59.9s (147.1s total within Vercel Fluid's 300s limit). All 103 automated tests, TypeScript, and production build pass.

## 2026-11-08 - Restored exam task tags and enforced harder generation

Cognitive-level names (Recall, Understanding, Application) and question subtypes are visible during active cloud and standalone exams again. Topic/objective hints remain post-submit. The generation checker now classifies cognitive level and subtype independently and replaces writer labels; hard/expert generation rejects items assessed as foundational. Writer instructions explicitly reject tone-based elimination and require answer-determining case details. No fixed cognitive quotas or claim of validated ME difficulty.

103 tests, TypeScript and production build pass. The separate annotation/all-account-AI change is deployed as PR19 / 6beed57 and eleven production Chrome checks pass. Only the existing favicon 404 occurred. Private Psychiatry-bank difficulty/metadata revision is separate from this public code change.


## 2026-11-08 - Reversible annotations and AI access for all accounts

Joe requested highlight-before-select, unhighlighting and strikethrough, then explicitly requested Gemini access for everybody. Replaced vignette DOM wrapping with plain-text offset annotations: persistent tool selection, selection-first toggles, partial erasing, overlapping highlights/strikes, lead-in/option support, and independent choice elimination. Answer selection is suppressed during drag selection; keyboard answer selection remains available. Annotation state remains local to the mounted question, like the previous highlighter.

Removed the owner AI allowlist from the shared authorization check. Every remotely verified, signed-in non-anonymous account can use generation, tutor, source analysis and OCR; preview disabling and token validation remain. No database or provider changes. Regression tests cover the updated access policy, invalid/anonymous token denial, and annotation overlap/removal. 102 tests, typecheck and build pass. Isolated Chrome exercised eleven interaction/layout checks at desktop and 390px; only the existing missing favicon warning occurred. Deployment/readback pending. Private QA artifacts are outside this public repo.


## 2026-11-08 - Vertex AI routing and Gemini 3.8 Flash migration

All server AI routes (`/api/generate`, `/api/analyze`, `/api/chat`, `/api/ocr`, and `/api/ai-status`) now share `lib/server/geminiClient.ts`, preferring Google Cloud Vertex AI service-account credentials (`GOOGLE_VERTEX_CREDENTIALS_JSON`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`) so requests draw from standard Cloud Billing and the monthly Google AI Pro Cloud credit instead of the depleted AI Studio prepay wallet (`HTTP 402`), while preserving `GEMINI_API_KEY` fallback. Upgraded the default fast model for `/api/analyze`, `/api/chat`, and `/api/ocr` from deprecated `gemini-2.5-flash` (which returns `404` on Vertex `global`) to `gemini-3.8-flash` (overridable via `GEMINI_FLASH_MODEL`), keeping `gemini-3.1-pro-preview` (overridable via `GEMINI_QUESTION_MODEL`) for `/api/generate` and `verifyDraft`. All 99 automated tests, TypeScript, production build, and live Vertex AI E2E checks across `/api/analyze`, `/api/chat`, and `/api/generate` + `verifyDraft` pass.

## 2026-11-08 - Review search and coverage scope

An independent design audit identified that review search omitted visible objective IDs and facts in options/explanations. Search now includes those fields. Coverage explains that its denominator is the project objective list, not all required modules or clinical competence. Post-submit source labels distinguish supplemental references and the primary objective; empty objective arrays no longer render a stray zero. No learner, scoring, model or billing changes. All 98 tests, TypeScript and the production build pass. Deployed UI readback pending.

## 2026-11-08 - Calibrated progress guidance and narrow layout

An isolated five-question live test showed the guidance overgeneralizing two flags as broad uncertainty. Guidance now refers to the actual sampled questions and avoids inferring overall ability from flags or a few cognitive-level items. At the browser's observed 288px layout width, navigation and review tabs overflowed; the header navigation now wraps and analytics tabs use two columns below the small breakpoint. 98 tests, typecheck and production build pass. Live deployment layout readback is pending.

## 2026-11-08 - Complete cited teaching context

Cross-topic imported questions can cite secondary teaching chapters absent from their primary objective topic. Tutor source selection and planned-question generation now include those complete attached chapters by exact cited filename; private recall examples remain excluded and course-first generation still excludes supplements. Added tutor input/send accessible names. 98 tests, typecheck and production build pass, including a cross-topic citation regression.

## 2026-11-08 - Live Gemini billing result

Import repair is deployed from PR #14. A real authorized generation request now reaches Gemini, which returns HTTP 402: prepaid credits depleted. Added explicit billing handling before generic RESOURCE_EXHAUSTED/rate-limit handling for generation, source analysis, tutor and extraction. All 97 tests, typecheck and build pass; SDK transport fixtures verify one call per route and actionable 402 feedback. No credit purchase or billing configuration change.

## 2026-11-08 - Production generation import repair

An authorized isolated-account browser test reached `/api/generate`, which crashed before model access: the deployed `generationVerifier.js` imported a nonexistent `services/generationEvidence.ts`. Enable TypeScript's relative extension rewriting so emitted server imports target emitted JavaScript throughout the dependency graph. Added a regression test that compiles and imports the real generation handler without its TypeScript sources, plus defensive response parsing for plain-text hosting errors. Local validation: 96 tests, typecheck and production build passed. Live deployment/retest outcome is pending; private study content and evidence stay outside this repository.

## 2026-10-01 - Practice timer no longer submits automatically

Removed expiry-triggered submission from the project player, answer/flag handlers, restored attempts, and standalone player. A visible pacing timer reaches zero without revealing answers; only an explicit Finish action submits. Submission timestamps reflect actual completion, including overtime. Withdrawn accidental-attempt IDs survive device merges and private backup restoration so a stale device cannot restore a cancelled result or close its recovered replacement. Friend shares omit recovery metadata.

Validation: 92 automated tests, TypeScript and production build pass. Isolated Chrome UI check crosses the deadline, answers afterwards, preserves flags, reloads without exposing keys, and submits explicitly with blanks scored wrong; desktop and 390px checks have no page errors or private network writes. Standalone Chrome also verifies expiry, later answers, reload and explicit submission. Its development-only StrictMode lock acquisition race was reproduced and fixed by skipping cancelled effect requests. Owner-specific recovery evidence is in Clerkship, not the public repo.


## 2026-10-01 - Actual exam calibration and course-supported practice

Added project exam-reference files shared by built-in generation and external instructions. Actual examples guide task demands and the source-blind answer checker, remain separate from teaching evidence and the tutor, and survive project sharing/backups. Course-first generation excludes explicitly marked supplemental notes. Written knowledge associated with every objective is eligible; sourceTopicIds retrieve clinical teaching across bucket boundaries. Removed arbitrary cognitive-level quotas and require plausible parallel distractors. Per-item invalid-source isolation, reference passage-copy checks and legacy FILE-marker compatibility prevent avoidable whole-set failures.

Added versioned withdrawal of weak banks: withdrawn items are absent from new practice, coverage and friend shares while old attempt snapshots/backups survive. Three-way configuration merging prevents an old tab's answer save from undoing repaired instructions or source mappings. Shared-project controls disclose inclusion of exam examples.

Validation: 90 automated tests, TypeScript and production build passed. Real Chrome synthetic tests verified reference-file import, written-skill coverage, desktop/390px layout and no page errors. Existing Fable partner identified source mapping, quote leakage, batch scope and persistence issues; implemented corrections have targeted regression tests. Private clinical-bank review and production deployment receipts are recorded in Clerkship, not this public repository. No schema changes or embedded course data.


## 2026-10-01 - Objective planning and checked generation

Blanks in submitted exams now count as misses throughout targeting and review. Added primary-objective coverage including absent questions and performance skills, one-click gaps/misses practice, distinct-item strength thresholds, and stable recheck chains that target a missed rule without clearing it on a different fact. Structured plans rotate across at most six complete source topics; legacy free-text projects retain generation/import and feedback.

Generation now includes a separate source-based Pro solve without the writer key or rationale. Choices and feedback bind by exact text before code balances answer letters. Clinical criteria/source passages, objective fit and planned rechecks are checked; per-item exclusions retain accepted questions and leave gaps visible. Exact quotations use normal/recovered PDF page markers, filenames are enum constrained, and unsupported/incomplete output is not saved. Writer and checking calls have explicit deadlines within Fluid 300s; no automatic paid retry. Private curriculum and clinical banks remain outside git.

Validation: 83 automated tests passed, TypeScript and production build passed, and Chrome synthetic blank/coverage/targeting workflow passed at desktop and 390px. The existing Fable partner closed five release blockers; the subsequent fixes require criteria checks, label supplement evidence, and handle thinking-only output exhaustion. Provider control checks accepted a supported task and rejected failed drafts, but rejection was partly quotation/polished-feedback gating, not proof of independent medical correctness. The live handler attempt used a disposable auth stub and an artificially lowered test output cap; it truncated before checking. No successful authenticated production 20-item write/check/save is claimed. Deployment and private project revision receipts belong to the Clerkship workspace.


## 2026-09-29 - Live usability verification follow-up

Production account check confirmed the same workspace for current and older projects, with existing progress retained. Removed the empty-library onboarding panel while a legacy attempt is in progress and suppressed a duplicate quota error message. Live synthetic generation reached Google and returned HTTP 429 with zero free-tier Pro quota; no successful generation is claimed. Saved exam/import/share workflows remain usable.

## 2026-09-29 - Consistent project workspace and recoverable tab handoff

All projects now use the same Exams / Progress / Materials navigation. Generation is a primary action with a dedicated settings screen; importing is an optional adjacent action. Added newcomer instructions, a single sharing dialog with recipient steps, visible legacy histories/unfinished attempts, modal keyboard handling, and consistent controls. Project URLs survive reloads. No course data, bank revisions, cloud rows, schema or AI access list were changed.

Replaced one-shot tab exclusion with queued Web Locks and cooperative save-before-handoff; the original tab requeues, failed saves retain ownership, and expired attempts complete after takeover. The availability endpoint checks auth/configuration without using Gemini. Actual quota errors are distinguished and remembered for the session, with an explicit recheck. No model downgrade, plan change or automatic paid retry.

Validation: 68 automated tests passed; TypeScript and production build passed. Real Chrome synthetic checks covered new/legacy/shared projects, import/start/answer/flag/reload/review, fresh-recipient sharing, two-tab handoff/close recovery, expiry, and 390px no-overflow layout. Existing Fable partner and Kimi reviewed public code; accepted findings were fixed. This does not certify clinical accuracy or a successful live Gemini generation. Release IDs and screenshots are tracked in the owning workspace delivery receipt.

## 2026-09-29 - Checked source quotations and recoverable lookup failures

Source analysis now returns structured evidence, verifies each quote against the named uploaded file, and distinguishes partial support, conflicting evidence and no matching passage. A missing passage does not imply the original PDF lacks it. Gemini overload/quota failures preserve their status and have an explicit retry action; errors no longer become tutor evidence. The tutor treats the authored key as a claim to assess, not an authoritative source. PDF text imports identify embedded-image gaps. The shared prompt limit is now 1,000,000 characters to accommodate complete recovered sources without truncation.

Validation: 59 tests, TypeScript and production build; a real Chrome component check exercised provider-error display then successful manual retry. Tests include invented quotations/filenames, absent evidence, provider 503, no automatic retries, PDF-image warnings and preservation of existing private/cloud workflows. Clinical source repairs are private and are not committed here.

## 2026-09-29 - Laboratory context and clinical question-writing checks

Updated shared built-in and external-packet instructions to require sourced laboratory reference intervals, distinguish those from clinical thresholds, include numerical interpretation, and review distractor plausibility and explanation consistency. Clarified that a stable patient does not automatically need another test when treatment is already indicated. Clinical banks and source material remain outside this public repository.

Validation: 54 automated tests, typecheck, production build and diff checks pass. These are software checks, not clinical calibration. Private item revisions have a separate clinical audit and preserve attempt snapshots.

## 2026-09-27 - Feedback typing and safe exam revisions

Fixed the feedback dialog losing focus after each typed character by giving it a stable component identity. Drafts survive closing/reopening; Copy feedback works without an email application, and Open email draft no longer points at a placeholder recipient or clears the text before delivery.

Added optional contentRevision to saved banks/imports/shares. Higher revisions win against stale device banks, while equal-version conflicts still stop and existing active/completed snapshots remain untouched. Shared writing rules reject gratuitous absolute qualifiers and answer-length cues. Private exam content remains outside this repository.

Validation: 54 tests, typecheck and production build pass. Chrome continuous typing, newline entry, copy status and close/reopen passed. Private content validation confirms four 20-item sets, all 80 stable IDs retained, 14–15 buckets per set (maximum two per bucket), and linked cases kept together. Cloud data update follows deployment; read the private receipt for its final result.

## 2026-09-27 - Live generation blocked by provider billing

One authorized production browser generation reached Google and returned 429 with free-tier Pro quota limit 0. AI Studio showed the linked billing account as inactive/unsupported; Cloud billing appeared paid, and AI Studio billing setup returned a system error. No new exam was generated. The owner must resolve provider billing before a successful end-to-end generation can be claimed. Do not repeatedly test a known zero quota. Source-sharing permission is settled and the project remains enabled; this is not an app consent gate.

## 2026-09-27 - Generation readiness audit

Claude partner reviewed the complete generation/import/account/history loop and found no reproducible data-loss defect. Addressed missing required registry fields in the Gemini response schema and malformed optional citation failures; added content-free token-usage logging. Joe approved sending relevant project sources to Gemini and the live generation test. The final private receipt owns the live result; mocked tests alone are not end-to-end proof. Cloud save and readback were already verified interactively.

## 2026-09-27 - Account storage correction

Joe explicitly rejected device-only FM delivery. Added account import approval and a direct Save to account path that preserves material, banks, history and unfinished timers. Cloud storage and Gemini consent are separate. Sign-in is required before the real account transfer; do not label the FM project cloud-saved without the observed write/readback. No raw course material belongs in this public repository.


## 2026-09-27 - Project workflow release

Joe requested implementation and finalization after Claude partner review. Branch `codex/project-workflow` extends existing projects rather than replacing the app. All curriculum, exams and review transcripts remain outside this public repo. README documents the complete workflow and current limits. Local imports work without login; cloud data belongs to the authenticated account. No schema migration.

The production AI allowlist retains the three existing non-test project-owner IDs. The verified disposable tester account is excluded; no new account is enabled. The setting takes effect on the new deployment. Paid live-generation and private-course-upload approvals were asked separately and are still pending. Do not run a billable call or upload course data just because mocked tests passed. Read the private delivery receipt for deployment IDs and remaining user actions.

## 2026-09-27 - Finalization in progress

The newly connected Vercel connector confirms the generator failure: retired model `gemini-3-pro-preview` returned 404 on 2026-09-26 at 22:59:45 UTC. Replacement default and mocked transport regression check are on `codex/fm-finalize`; 24 tests, typecheck and build pass. No database changes or paid API calls. Clinical exam files remain outside this public repository.

## 2026-09-26 — Import/share release

Joe asked to finish friend sharing and make the mode usable from the normal app. Added links from sign-in and project list; exam-only export and a copyable friend message preserve each learner's answers/history separately. 23 tests, typecheck and build passed. Browser share download/copy and fresh-learner import/start passed. Production question-model default is retained to avoid coupling this release to the unconfirmed generator repair. No database changes. Private question files remain outside git and hosting.

## 2026-09-26 — Private practice preview in progress

Branch `codex/fm-private-practice` starts at `87d38f7`. Build an isolated, browser-local practice route for imported, reviewed exams; preserve the existing cloud app and projects. No database migrations, production deployment, or merge to main. Keep all course documents, objective catalogs, private exams and recalled exam material outside this public repository and hosting bundle. Use synthetic fixtures only for tests.

Minimum scope: validated exam imports, stable item and objective IDs, saved answers and flags, a resumable timer, review/history, backup export and visible persistence failures. Disable paid AI handlers on preview deployments. Existing cloud authentication and storage remain separate.

Vercel/Supabase connectors are not exposed to this Codex thread as of startup. The database host resolves; restoration and retained data counts were reported by the separate Claude audit, not queried here. The authenticated Vercel dashboard is accessible through Chrome. Its Hobby log time picker offers the last hour; the earlier reported generation failure is outside that window. The upstream error remains unconfirmed. No paid AI test calls were made.

Implementation is in `practice.html`, `practice.tsx`, `components/PrivatePractice.tsx` and `services/privatePractice.ts`. Imported data is validated against its accompanying registry; no curriculum registry is bundled. Static CSS avoids the cloud page's external scripts. Production CSP blocks connections from this page. The original app entry, cloud storage and authentication are unchanged. QuestionCard now escapes the original vignette before supporting local highlights and suppresses metadata hints/tutor controls in private mode.

Validation: 22 automated tests cover the import/state/timer helpers, rendering of old cloud cards versus private cards, and all four API handlers rejecting preview requests before model access. Chrome import → start → answer → flag → reload → submit → export → restore passed with synthetic data. Recovered 1 correct / 3 total, 2 answered and one flag; restoring the same backup did not duplicate history. Restoring an expired attempt auto-submitted once. Importing again retained both histories and showed the repeated-item count. A simulated storage quota failure produced the visible not-saved banner; restoring storage and retrying saved successfully. A second tab was blocked by the writer lock. At a 390px device viewport the document width and scroll width both measured 390px. Zero network request events were recorded during backup import/expiry; no framework errors were logged.

Dependency audit: both baseline `87d38f7` and this branch report the same 16 production-dependency advisories (1 low, 3 moderate, 10 high, 2 critical). No new production package advisories. Dependency upgrades are not mixed into this preview; the pre-existing backend/tooling advisories need separate work. TypeScript/build success is not a clean security audit.
