# Student analytics and recommendation methodology

Phase 5 derives each student's dashboard from persisted official executions and the problem catalog. The authenticated student is the unit of isolation. Dashboard reads work with the judge disabled and spend zero JDoodle credits.

## Eligibility and practice accuracy

Milestone 6.2 reuses the eligibility predicate for initial revision scheduling and historical reconciliation. It uses terminal completion time for the originating solve. Milestone 6.3 uses the same eligibility predicate for explicit official review evidence and the assessed topic scores for smart revision ranking. Track progress and daily goals remain planned consumers. Phase 5 activity continues to use submission creation time in Asia/Kolkata. [Revision implementation](REVISION_ENGINE.md) · [Review and ranking methodology](REVISION_REVIEWS.md)

The [User model](../server/src/models/user.model.js) supplies the student's identity. A single [Execution model](../server/src/models/execution.model.js) stores both official submissions and temporary jobs. **Submit Code** writes `type: submission` and `operation: submission`. **Run Code** writes `type: sample-run` or `type: custom-run` and `operation: run`. The job's `provider` identifies JDoodle or the development mock. [Queue admission](../server/src/services/judge/queue.js)

An eligible execution belongs to the caller and has `type: submission`, `operation: submission`, `provider: jdoodle`, a stored submission timestamp, a completed status, a terminal timestamp, and an assessable result. Failure and quota markers exclude a record from scoring. The official submission filter and verdict allowlist live in [analyticsPolicy.js](../server/src/constants/analyticsPolicy.js), alongside scoring weights, evidence thresholds, and analytics defaults. The policy shares the existing practice and verified completion rules from [verdicts.js](../server/src/services/judge/verdicts.js).

| Stored result | Effect on analytics |
| --- | --- |
| `accepted_output_based` | Success when the full scheduled suite was executed, compared, and matched, with the output-based grading method. This earns practice credit. |
| `wrong_answer_output_based` | Unsuccessful when the full suite was executed and compared, with fewer matches than scheduled cases and the output-based grading method. |
| `accepted` | Successful when the stored judge outcome carries the trusted `countsForProgress` flag. The worker marks verified results with `gradingMethod: verified_execution`. Earlier verified records can carry the flag with no explicit grading method. |
| `wrong_answer`, `compilation_error`, `runtime_error`, `time_limit_exceeded`, `memory_limit_exceeded` | Unsuccessful when the existing verified-outcome flag is present. An assessable verified failure can end grading before the full suite runs. |
| `inferred_compilation_error`, `inferred_runtime_error`, `output_limit_exceeded` | Unsuccessful when a completed job evaluated at least one case. Inferred Java verdicts retain their labels and unverified status. |
| `judge_error`, `quota_exceeded`, cancellations, incomplete jobs, `execution_error`, and unassessable output verdicts such as `all_outputs_matched_unverified` | Excluded from practice scoring. Genuine official records may still appear in recent activity and in the excluded counts. |
| Mock, sample runs, and custom runs | Outside student analytics, including recent activity. |

Accuracy is `100 × successful eligible attempts ÷ all eligible attempts`. With 18 successes, six assessable failures and two infrastructure failures, accuracy is 75%. Accuracy is null with zero eligible attempts. The verdict chart uses the same denominator. Distinct completions group by problem ID and count any eligible success. Multiple successes add to submission totals but earn one global completion. One problem can have both an output-based and a verified success, so the two completion subtotals can overlap.

Student progress is computed when requested. Phase 4 derives library and progress status from execution rows in [judge/read.js](../server/src/services/judge/read.js). Phase 5 uses the same persisted evidence and groups eligible official attempts in [analytics/queries.js](../server/src/services/analytics/queries.js). There is no separate submission, execution-job, or student-progress collection.

## Difficulty and history

The published Java catalog supplies each difficulty denominator. Attempts, successes, and unique completions in those rows belong to the currently published problems at their current difficulty. Coverage is `100 × unique completed published problems ÷ available published problems`, or null when none are available. Lifetime counts keep archived and missing problems and attribute difficulty by the stored difficulty of the first eligible success. An archived problem can contribute to history, streaks and topic evidence while being absent from current completion percentages and recommendations.

The [Problem model](../server/src/models/problem.model.js) stores difficulty as `easy`, `medium`, or `hard`, and topics as an array of IDs from the shared [topic catalog](../server/src/constants/problemTopics.js). An execution captures the revision and difficulty at submission time. Analytics use the current topic tags of its referenced problem, including archived records, because the execution carries no topic snapshot. Retagging can change historical topic breakdowns. Missing references still count toward lifetime totals and activity and have no topic attribution. A multi-topic problem contributes its full evidence to each tag. Global counts come from problem IDs directly.

## Topic evidence and weakness analysis

The [existing taxonomy](../server/src/constants/problemTopics.js) supplies 24 topics. [Overview aggregation](../server/src/services/analytics/overview.js) combines per-problem facts and catalog counts, and [scoring.js](../server/src/services/analytics/scoring.js) applies the policy.

- **Accuracy** is the share of eligible submissions that succeeded. **Catalog coverage** is the share of published problems in the topic that were completed. It measures breadth of practice.
- **First-attempt success rate** divides problems whose first eligible submission succeeded by all distinct attempted problems in that topic. Average attempts to first success uses completed problems only and counts eligible attempts up to and including each first success.
- **Recent accuracy** uses the last 30 Kolkata calendar dates, including today. Last-practiced date and recent counts expose recency. Older and recent accuracy can be compared in the topic reasons.
- **Topic score** is 40% accuracy + 25% coverage + 20% first-attempt success + 15% recent accuracy. Omit an unavailable, nonfinite, or out-of-range component and divide by the sum of the remaining weights. Each effective weight is its configured weight divided by that same sum. A measured zero keeps its weight. An omitted component is null with an effective weight of zero. When no score can be calculated, all effective weights are zero.
- **Score and display** use separate fields. The raw score remains on the 0–100 scale for classification and rankings. The display uses one decimal place and stays below the next band when rounding would cross 40, 60, or 80. For example, a raw 39.99 is displayed as 39.9 with the Weak classification.

For 40% accuracy, 30% coverage, 20% first-attempt success, and 50% recent accuracy, the score is `16 + 7.5 + 4 + 7.5 = 35`, which is **Weak** once the evidence minimum is met. With no recent evidence, the same earlier components give `27.5 ÷ 0.85 ≈ 32.35`. The effective weights are about 47.06%, 29.41%, 23.53%, and 0%.

The minimum is three distinct problems and five eligible submissions. Zero eligible submissions gives **Not Started**. Evidence below either threshold, or a complete absence of usable components, gives **Insufficient Data**. Both states return null scores. Sufficient evidence gives **Weak** below 40, **Needs Improvement** from 40, **Proficient** from 60, and **Strong** from 80. A catalog with fewer than three published problems is flagged separately. Historical evidence can meet the threshold even after catalog shrinkage.

Confidence describes recorded evidence volume. Low applies to unassessed topics. Moderate requires an assessment, and High requires ten distinct attempted problems and 20 eligible submissions. High confidence can accompany a Weak score. Strongest and lowest assessed topics use unrounded score, confidence, distinct problems, and then topic ID as a stable tie-break. Use the Weak and Needs Improvement groups to identify areas for improvement. The lowest assessed topic can itself be Strong.

Each assessment returns up to seven reasons backed by measured evidence, missing inputs, or unmet minimums. The [analytics policy](../server/src/constants/analyticsPolicy.js) holds the thresholds, templates, and status-specific suggestions. Suggestions stay at topic level and account for a topic with no published problems. This is a rule-based practice indicator. The scores have not been scientifically validated as a measure of DSA mastery, and confidence has no probability interpretation.

## Problem recommendations

[recommendations.js](../server/src/services/analytics/recommendations.js) ranks unfinished published Java problems. Java is the only available language in the current workspace, and the existing catalog is global for authenticated students.

The selected target topic contributes up to 45 points for learning need. Difficulty suitability adds 25 for an Easy or appropriate progression problem, 18 for a suitable Medium in a lower-assessed topic, or 10 for a Medium fallback. An earlier eligible attempt adds 20, and breadth adds 10 for an unstarted topic. Cold starts use the breadth bonus for foundational topics and consider Easy only. Among several tags the highest scoring eligible topic wins, with the stable topic ID resolving a tie.

An Easy completion in a proficient or strong topic supports a Medium recommendation. Two Easy completions support Medium practice in lower-assessed topics. Otherwise Medium is a fallback when there is no unfinished Easy problem for that tag. Hard requires a proficient or strong topic and two published Medium completions for that topic. Ranking ties resolve by problem number and ID. The shortlist takes at most two per target before filling remaining places from additional candidates. The default limit is eight and the upper bound is 20. Each item provides its category, target, reason, and previous-attempt indicator. A completed, unavailable, archived, or draft problem does not enter the normal shortlist.

## Activity, trends, and streaks

Records use the UTC `createdAt` timestamp of the submission. MongoDB converts it with `$dateToString` in `Asia/Kolkata`, the documented default because the user model has no timezone preference. API date keys use `YYYY-MM-DD`. [analyticsDates.js](../server/src/utils/analyticsDates.js) adjusts the calendar date labels to handle month ends and leap days. For example, 18:30 UTC falls on the next Kolkata date.

The heatmap fills 365 dates, including today, with zeroes for inactive days. It shows eligible attempts, successful submissions, and distinct problems with a success on that date. Its levels use 0, 1–2, 3–5, 6–9, and 10+ attempts. A repeated success can appear in the day’s completed count without increasing lifetime completions.

The trend response supports 7, 30, and 90 dates. Each date adds unsuccessful submissions, first-time completions, cumulative lifetime completions, and accuracy. The first success for a problem is determined across its whole history, and cumulative progress begins with completions before the displayed window. No-attempt accuracy is null and the line chart leaves gaps. The dashboard formats UTC timestamps for recent submissions in the same timezone.

An active day contains at least one eligible attempt. A day with only eligible wrong answers still counts. The current streak is the run of consecutive active days ending today or yesterday. Missing a complete day drops the current streak to zero. The longest streak and active-day count use lifetime evidence.

## Practice readiness

This indicator reflects CodeCampus practice data. It does not predict hiring outcomes. [The policy file](../server/src/constants/analyticsPolicy.js) names the 13 foundational topics from Arrays through Recursion and seven intermediate topics from Backtracking through Dynamic Programming in the topic policy lists.

| Component | Weight | Calculation |
| --- | --- | --- |
| Topic competency | 30% | Mean score of assessed foundational and intermediate topics. Assessment coverage reports the proportion of currently available topics in that set that are assessed. |
| Practice accuracy | 25% | Lifetime eligible submission accuracy. |
| Difficulty progress | 20% | Weighted catalog completion with Easy 30%, Medium 50%, Hard 20%. Normalize weights across available difficulties. |
| Consistency | 15% | Days with eligible activity in the last 30 calendar days divided by 30, scaled to 100. |
| Practice breadth | 10% | Available foundational and intermediate topics with eligible evidence divided by all available topics in that set. |

Readiness requires ten eligible submissions, five distinct problems, two assessed relevant topics, and values for all five components. Otherwise it returns an insufficient-data status and the component evidence that is available. High confidence additionally requires 30 submissions, ten distinct problems, and four assessed available topics including at least one with high topic confidence. Other scored results have moderate confidence.

For competency 70, accuracy 80, weighted difficulty 47.5, consistency 50, and breadth 66.67, the score is about `21 + 20 + 9.5 + 7.5 + 6.67 = 64.67`. The bands are **Building Foundations** below 40, **Developing** from 40, **Progressing** from 60, and **Advanced Practice Progress** from 80. The raw value determines the band, while the one-decimal `displayScore` stays within it. A raw 59.99 appears as 59.9 and is labeled Developing. The response also gives suggestions and methodology version `1`.

## Development learning guide

1. **Start at the request boundary.** [studentAnalytics.routes.js](../server/src/routes/studentAnalytics.routes.js) requires the existing JWT guard and current student role. [analytics.validator.js](../server/src/validators/analytics.validator.js) rejects unknown keys and caps inputs. The controller uses `request.user.id` as its only owner input. This keeps the aggregation inaccessible to a caller changing a student ID in the URL.
2. **Follow one submission through MongoDB.** In [queries.js](../server/src/services/analytics/queries.js), `$match` limits work to the owner's official submissions and the eligibility policy. `$project` limits fields and derives the local calendar day. `$setWindowFields` numbers a problem's eligible attempts in timestamp and ID order. `$group` reduces them to one row per problem and `$top` selects first evidence. `$lookup` reads current topic tags by `problemId` with a projected join. The activity query groups by date and problem first, so repeat successes on a day count as one completed problem in that cell.
3. **Distinguish rates from unique counts.** [aggregateOverview()](../server/src/services/analytics/overview.js) increments a completion only once for each grouped row with a first success. It adds all successes for the accuracy numerator. [percentage() and assessTopic()](../server/src/services/analytics/scoring.js) preserve null denominators and apply evidence thresholds before scoring.
4. **Explain the rules in an interview.** A student can inspect the inputs that changed the topic score and the evidence that qualifies that topic for assessment. The recommendation service ranks real unfinished choices by need and readiness. Cold-start rules work with zero training data and produce repeatable suggestions, which is appropriate for a small catalog and a free-tier app.
5. **Trace a date into a chart.** [buildActivity()](../server/src/services/analytics/activity.js) zero-fills dates and derives cumulative counts. [calculateStreaks()](../server/src/utils/analyticsDates.js) handles calendar continuity. [ActivityPanels.jsx](../client/src/components/analytics/ActivityPanels.jsx) slices the API's 90-day trend array into the selected window and passes it into [AnalyticsCharts.jsx](../client/src/components/analytics/AnalyticsCharts.jsx). The daily-data table exposes the values as text.
6. **Trace the readiness score.** [calculateReadiness()](../server/src/services/analytics/scoring.js) combines the five components after the evidence gate. [PracticeSummary.jsx](../client/src/components/analytics/PracticeSummary.jsx) shows the weights, confidence, suggestions, and disclaimer.
7. **Check the index before adding one.** The current owner/type/date execution index avoids searching other students' histories. The published catalog query uses its status prefix, and `$lookup` uses the problem ID index. Raw attempt documents stay inside MongoDB and only one fact row per attempted problem and one bucket per active day cross into Node.js. Recent records use positive field projections and a small response serializer. Source, snapshots, raw provider data, and auth records stay outside the analytics response.

## MongoDB pipelines step by step

An aggregation pipeline feeds the output of each stage into the next one. In [queries.js](../server/src/services/analytics/queries.js), a MongoDB field reference such as `'$problemId'` means “take the value of this field from the current document.” The code converts the authenticated user's ID string to a MongoDB ObjectId so the first filter matches the stored type.

### Overview, difficulty, and topic facts

1. **`$match`** starts with the student ID, official job markers, and a submission timestamp up to the request time. It adds the Milestone 5.1 eligibility policy. Provider-failed submissions and other students' submissions are outside this stream.
2. **`$project`** keeps the problem ID, saved difficulty, timestamp, and verdict. `$dateToString` derives the Kolkata calendar date. `$in` sets a boolean for the two successful verdicts. Large fields such as source and case snapshots are discarded before sorting.
3. **`$set`** adds a `recent` flag. `$gte` checks whether the local date is on or after the first date of the 30-day window, including today.
4. **`$setWindowFields`** starts a separate sequence for each problem. It orders rows by ascending submission time, then ascending ID. The running `$sum: 1` gives each eligible attempt its position. In a wrong-answer, accepted, accepted sequence, the positions are 1, 2, and 3.
5. **`$group`** reduces each problem to one row. `$sum` counts attempts and conditional successes. The output-based counter increments only for its specific acceptance label. One `$top` retrieves the first attempt's success flag. Another puts successes first and finds the earliest one, preserving its attempt position and saved difficulty. `$max` gives the latest local practice date. The recent conditional sums count recent attempts and successes. `$addToSet` collects at most 30 recent date labels and a temporary null marker.
6. **`$lookup`** joins the grouped problem ID to `problems._id` and selects only the topic tags. MongoDB performs the join in the pipeline. An archived record can still supply its tags. A missing problem leaves an empty join.
7. **Final `$project`** sends one compact row for each attempted problem to Node.js. It returns null for first success when the problem has no successful attempt. `$setDifference` removes the null date marker. `$ifNull` supplies an empty topic list when tags are unavailable.

In parallel, the catalog query reads published Java problems in problem-number order. [overview.js](../server/src/services/analytics/overview.js) uses a map keyed by problem ID to combine each catalog record with its attempt facts. The sequence above adds three eligible submissions, two successes, and one lifetime completion. Its first-success position is 2. If the problem has two topic tags, its evidence feeds both topic rows. A published copy contributes to the current difficulty count. If it is archived, its lifetime completion and available historical topic evidence still count.

The overview also runs `countDocuments` with the same official owner scope and the two infrastructure verdicts. It leaves pending and cancelled statuses outside that count. This gives the overview its exclusion count without running chart, streak, or recent-activity queries. Both published-catalog breakdown endpoints share the same fact read and avoid running recommendations or readiness calculations.

### Dedicated recent activity

1. **`$match`** selects the owner's genuine official submissions. The list can include a queued or failed submission so the student can see its status.
2. **`$sort`** asks for newest submission time first and descending ID to break ties. The existing owner/type/time/ID index supplies this order.
3. **`$limit`** takes only the requested 1–8 submissions. The next stages work on this short list.
4. **`$project`** keeps the safe display fields and the internal fields required to evaluate the eligibility policy.
5. **`$facet`** produces two arrays from those same rows. The first returns only the display fields. The second applies `$match` with the eligibility rules and returns only the IDs that qualify. The [activity serializer](../server/src/services/analytics/activity.js) combines them to set `eligibleForAnalytics` and `practiceCompleted` without shipping case details or eligibility internals.

### Consolidated activity

- **Daily counts** match eligible submissions, project local date, problem ID, and success, group by date plus problem, then group by date. This counts a problem once per date even if it earns multiple acceptances that day. The final sort returns oldest dates first for streak calculations.
- **First completions** match eligible submissions and then the successful verdicts. Grouping by problem selects the earliest submission timestamp with `$min`. The next projection derives its local date. The final group counts first completions per date and puts older completions in an `earlier` bucket for cumulative trends.
- **Verdicts and latest submissions** match official owned submissions, sort newest-first, and project the fields used by the summary. The `$facet` branches count eligible verdicts, count all official verdict and status pairs for the exclusion summary, and take the latest eight summaries plus eligible IDs. This shares a single database read across those parts of the consolidated response.

The pipelines reuse the execution index `{ userId: 1, type: 1, createdAt: -1, _id: -1 }`, the problem catalog index `{ status: 1, problemNumber: 1 }`, and the built-in problem `_id` index. No new index is required. [MongoDB schema and index notes](DATABASE_SCHEMA.md#implemented-in-phase-5)

## Architecture and capacity

The two consolidated routes share the policy and use existing records immediately. See the [API specification](API_SPEC.md#implemented-in-phase-5). The existing dashboard profile endpoint and submission history remain available. The dashboard loads overview and activity independently using the existing token-refresh client. No application cache, analytics job, new collection, index migration, backfill, or rejudge is needed.

The exact lifetime counters process the owner's matched history on each load. The overview also reads compact published catalog metadata to rank recommendations. The window operation can need an in-memory sort, while the chart and recent-response sizes are fixed. The aggregation runs with disk spilling disabled, matching the Atlas Free behavior. Large single-student histories, many simultaneous readers, or a much larger catalog would need fresh measurement on the target Atlas tier. Local query timings describe the tested fixture only. [Atlas Free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/)

A larger catalog can change a student's coverage even when their personal history is unchanged. The small library and heuristic grading reduce what can be inferred from a topic score. Rankings use explicit practice rules and are sensitive to current tags and the catalog.

## Manual verification

Use Windows PowerShell from the repository root. Keep the existing environment file. Configure MongoDB and JWT settings only where missing. A configured provider is optional for analytics.

```powershell
npm.cmd --prefix server ci
npm.cmd --prefix client ci
# Run each in its own PowerShell terminal
npm.cmd --prefix server run dev
npm.cmd --prefix client run dev
```

Open the URL printed by Vite, sign in as a student, and open `/student/dashboard`. The setup and catalog instructions are in the [README](../README.md#installation). A fresh unseeded catalog correctly shows no recommendations.

Use disposable QA data for outcomes that require a populated execution history. The three database integration suites each use `describe.skipIf(!port)` on `CODECAMPUS_TEST_MONGO_PORT`, so an unset or empty value skips the whole suite. A supplied value must be a four- or five-digit port string at most 65535. Setup connects directly to `127.0.0.1` on that port and requires MongoDB's `hello` to return both `setName` and `isWritablePrimary: true`. An invalid port, an unreachable database, or a standalone or secondary server fails setup. The suites generate their own database names and drop only those databases. They need neither Atlas nor JDoodle credentials.

| Suite | Generated database prefix |
| --- | --- |
| [Problem library integration](../server/tests/problemIntegration.test.js) | `codecampus_phase3_test_` |
| [Judge integration](../server/tests/judgeIntegration.test.js) | `codecampus_phase4_test_` |
| [Analytics integration](../server/tests/analyticsIntegration.test.js) | `codecampus_phase5_test_` |

Run the eligibility unit tests without MongoDB using `npm.cmd --prefix server test -- tests/analyticsPolicy.test.js`.

```powershell
# Substitute the port of your disposable local replica set.
$env:CODECAMPUS_TEST_MONGO_PORT = '27955'
npm.cmd --prefix server test
Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT
npm.cmd --prefix client test
npm.cmd --prefix client run lint
npm.cmd --prefix client run build
node scripts/validate-postman.mjs
```

| Scenario | Steps and expected result |
| --- | --- |
| New student | Register and sign in. With a published catalog, the dashboard shows Easy recommendations, no official history, and null accuracy, topic scores, and readiness. |
| First success | In an isolated fixture, move one official submission to completed with a valid output-based acceptance. Return to the dashboard or use Refresh. Unique completed increases by one, the eligible and successful totals increase, the activity cell updates, and the recommendation disappears. |
| Repeat success | Persist another eligible success for the same problem. Successful submissions increase. Unique completion and first-time completions stay the same. |
| Wrong answer | Persist a complete output-based mismatch. Eligible and unsuccessful counts increase, accuracy changes, and unique completed stays the same. |
| Infrastructure failure | Persist a terminal provider/quota failure. Recent activity and excluded verdicts can reflect it. Practice accuracy, weakness evidence and consistency stay the same. |
| Weak and strong topics | Use at least three distinct problems and five eligible attempts per topic. With low accuracy/breadth in one and repeated genuine successes across the published problems in another, open **Topic analysis** and expand each row to inspect the score reasons. Suitable unfinished practice should link to the workspace. |
| Account isolation | Sign out of an account with practice history, then sign in as a new student. Refresh, go back and open the dashboard directly. The new session should see only its own counts and history. Coordinator and administrator visits to the student route are denied. |
| Archived problem | Archive a completed problem in the disposable catalog. Compare the lifetime total and published difficulty panel before and after. The lifetime total stays, the published denominator changes, and that problem is absent from recommendations. |
| Credit-free reads | With the judge disabled, open the dashboard, switch trend periods, and click Refresh. In the browser Network panel verify analytics requests are GETs. In the isolated test database, compare the judge usage collection and execution counts before and after. Both stay the same. |

For exported API examples and checks, import the Postman collection and local environment, sign in with the relevant roles, and run **Phase 5 • Student Analytics**. The empty-overview request uses a fresh second student token from **Execution Authorization Tests**.

### Verify weakness assessment scenarios in Postman

1. Start a disposable writable MongoDB replica set bound to `127.0.0.1` as described above. From the project root, start the fixture API in its own PowerShell terminal. Substitute your disposable MongoDB port if it differs from this example.

   ```powershell
   $env:CODECAMPUS_TEST_MONGO_PORT = '27959'
   node server/tests/manual/weaknessServer.js
   ```

2. Import the existing CodeCampus collection and local environment. Set `baseUrl` to `http://127.0.0.1:5096` and `frontendOrigin` to `http://localhost:5173`. These values select the fixture API and its configured local origin. The runner generates a separate database, checks for a local replica-set primary, and keeps grading disabled.
3. For cases A–E, set `studentEmail` using the table below and set `studentPassword` to `synthetic weakness fixture password`. Send **Authentication → Login student**, then **Phase 5 • Student Analytics → Topic analytics**. Find the `graph` row in `data.topics` and check `data.topicAssessment` for the group and rank results. Log in again after changing accounts.

   | Case | Fixture email | Expected result |
   | --- | --- | --- |
   | A. Fresh | `weakness-fresh@example.test` | HTTP 200, Not Started, null score, null strongest and lowest, zero assessed topics |
   | B. Sparse | `weakness-sparse@example.test` | HTTP 200, Insufficient Data, five eligible submissions on one problem, null score, reason shows the three-problem minimum |
   | C. Low performance | `weakness-weak@example.test` | HTTP 200, Weak, score 0, Graph in `groups.weak`. Five assessable wrong answers count. The fixture's provider, quota, mock, custom, and legacy unverified results are outside those five. |
   | D. High performance | `weakness-strong@example.test` | HTTP 200, Strong, score 100, five eligible successes across four completed problems. Graph is the lowest assessed topic because it is the only assessed topic. `groups.weak` is empty. |
   | E. Older practice | `weakness-older@example.test` | HTTP 200, Strong, score 100, `recentAccuracy: null`, `recentAttempts: 0`, and `effectiveWeights.recentAccuracy: 0`. Remaining weights sum to 1. |
   | F. Anonymous | No sign-in needed | Send **Reject anonymous topic assessment** and expect HTTP 401. |

4. Press Enter or Ctrl+C in the fixture terminal to close the API and drop its generated database. These accounts and submission histories exist only in that disposable database.

### Run the isolated MongoDB integration suites

Phase 6 uses this same disposable replica-set workflow. Its final audit includes an explicit check that a conceptual revision changes daily review activity without changing official practice or verified completion counts, curriculum progress or persisted executions. For the current regression counts, Newman and browser runners, consult the [Phase 6 final audit](PHASE_6_AUDIT.md).

Use MongoDB Community 8.0 on your computer and install the repository's backend test dependencies. The commands below create a new data directory under the ignored `.cache` directory. In a PowerShell terminal at the repository root, run the test server on an unused loopback port. If `mongod` is outside PATH, invoke the absolute path to your installed binary.

```powershell
$phase5Port = 27960
$phase5Probe = [System.Net.Sockets.TcpClient]::new()
try {
  try { $phase5Probe.Connect('127.0.0.1', $phase5Port) } catch [System.Net.Sockets.SocketException] {}
  if ($phase5Probe.Connected) { throw 'Choose an unused loopback port before continuing.' }
} finally { $phase5Probe.Dispose() }
$phase5Data = Join-Path (Get-Location) ('.cache\phase5-mongo-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $phase5Data | Out-Null
mongod --bind_ip 127.0.0.1 --port $phase5Port --replSet phase5qa --dbpath $phase5Data
```

Leave that terminal running. In a second PowerShell terminal at the repository root, initialize the new test replica set using the MongoDB driver already installed with Mongoose. If you chose a different port, substitute it in the connection string, member host, and test variable.

```powershell
@'
import mongoose from './server/node_modules/mongoose/index.js';
const client = new mongoose.mongo.MongoClient(
  'mongodb://127.0.0.1:27960/?directConnection=true',
  { serverSelectionTimeoutMS: 6000 },
);
try {
  await client.connect();
  const admin = client.db('admin');
  await admin.command({ replSetInitiate: { _id: 'phase5qa', members: [{ _id: 0, host: '127.0.0.1:27960' }] } });
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const hello = await admin.command({ hello: 1 });
    if (hello.setName === 'phase5qa' && hello.isWritablePrimary) {
      console.log('Disposable test replica set is ready.');
      break;
    }
    if (attempt === 39) throw new Error('The test replica set did not become primary.');
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
} finally { await client.close(); }
'@ | node --input-type=module -
if ($LASTEXITCODE -ne 0) { throw 'Disposable MongoDB startup failed.' }
$env:CODECAMPUS_TEST_MONGO_PORT = '27960'
try { npm.cmd --prefix server test } finally { Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT }
```

The full suite includes 13 problem, 36 judge, and 13 analytics integration tests. It skips those suites when the test-port variable is unset or empty. Invalid ports, unreachable servers, and non-primary MongoDB instances fail setup. The test suites construct their own loopback URI and generated database names, and clean up those databases after testing. Stop the disposable `mongod` with Ctrl+C in the first terminal. The existing local environment and Atlas database are outside this workflow. [Final test counts](PROGRESS.md#phase-5-final-audit--milestone-58)

## Phase 5 file map

### Added

| File | Purpose |
| --- | --- |
| `server/src/constants/analyticsPolicy.js` | Eligibility, evidence thresholds, settings, weights, and bands |
| `server/src/controllers/studentAnalytics.controller.js` | Database readiness and response envelopes |
| `server/src/routes/studentAnalytics.routes.js` | Private authenticated GET routes with role checks and throttling |
| `server/src/validators/analytics.validator.js` | Strict recommendation limits and trend periods |
| `server/src/services/analytics/queries.js` | Owner-scoped aggregation, projected catalog reads, and bounded recent activity |
| `server/src/services/analytics/overview.js` | Lifetime counts, catalog progress, and combined overview |
| `server/src/services/analytics/scoring.js` | Topic classification, confidence, and readiness formulas |
| `server/src/services/analytics/recommendations.js` | Candidate restrictions, deterministic ranking, and explanations |
| `server/src/services/analytics/activity.js` | Heatmap, trends, verdicts, and recent activity serialization |
| `server/src/utils/analyticsDates.js` | Kolkata calendar keys and streak arithmetic |
| `server/tests/analytics.test.js` | Deterministic scoring, ranking, calendar, and readiness tests |
| `server/tests/analyticsPolicy.test.js` | Database-free tests for the official submission scope, terminal guards, and grading predicates |
| `server/tests/analyticsIntegration.test.js` | Isolated MongoDB and HTTP tests for ownership, eligibility, and history |
| `server/tests/weaknessAnalyzer.test.js` | Score normalization, invalid inputs, boundaries, confidence, and ranking tests |
| `server/tests/helpers/weaknessFixtures.js` | Shared synthetic student and submission scenarios for automated and manual checks |
| `server/tests/manual/weaknessServer.js` | Loopback fixture API with isolated database cleanup |
| `client/src/pages/StudentDashboardPage.jsx` | Student dashboard composition, data loading, and refresh |
| `client/src/pages/studentDashboard.css` | Responsive dashboard, heatmap, chart, and panel styling |
| `client/src/components/DashboardProfile.jsx` | Shared profile details for all dashboard roles |
| `client/src/components/analytics/ActivityHeatmap.jsx` | Calendar levels, day labels, keyboard navigation, and streaks |
| `client/src/components/analytics/ActivityPanels.jsx` | Trend controls, verdict and recent submission views |
| `client/src/components/analytics/AnalyticsCharts.jsx` | Lazy Recharts line and donut views |
| `client/src/components/analytics/PracticeSummary.jsx` | Difficulty, topic evidence, recommendation, and readiness panels |
| `client/src/utils/analytics.js` | Labels, percentages, dates, and topic links |
| `client/tests/analytics.test.js` | Dashboard rendering and formatting tests |
| `docs/ANALYTICS_METHODOLOGY.md` | Formulas, worked examples, learning guide, and verification steps |

### Modified

| File | Change |
| --- | --- |
| `AGENTS.md` | Records the approved Phase 5 boundary |
| `README.md` | Release, setup, and analytics verification instructions |
| `docs/PROJECT_SPEC.md` | Phase 5 deliverables and later scope |
| `docs/ARCHITECTURE.md` | Analytics request and rendering flow |
| `docs/DATABASE_SCHEMA.md` | Analytics data sources, index reuse, and history limitations |
| `docs/API_SPEC.md` | Consolidated endpoint contracts, examples, and error behavior |
| `docs/PROGRESS.md` | Automated, browser, and isolated runtime results |
| `server/src/app.js` | Mounts the analytics router |
| `server/src/services/judge/verdicts.js` | Exports existing grading predicates and inferred verdicts for reuse |
| `server/src/services/judge/read.js` | Reuses the shared Phase 4 grading predicates |
| `client/src/pages/DashboardPage.jsx` | Loads the student view on the existing route and reuses the shared profile component |
| `client/src/pages/LandingPage.jsx` | Links the current release to practice and analytics |
| `client/src/pages/RoadmapPage.jsx` | Marks Phase 5 as available |
| `client/package.json`, `client/package-lock.json` | Pin Recharts and its dependencies |
| `postman/CodeCampus.postman_collection.json` | Phase 5 folder with 15 read-only requests and assertions |
| `scripts/validate-postman.mjs` | Validates the new folder and its request scripts |
