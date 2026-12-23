# Placement track backend

Milestone 6.4 implements global administrator authoring. The [approved contracts](PHASE_6_CONTRACTS.md#placementtrack) define the fields and bounds. The track's immutable slug identifies the catalog resource. The edit version protects each change, and the published version advances only on publication. Archive is terminal. Preview returns safe problem metadata, availability, and publication issues. All admin requests require an active administrator, strict validation and private cache headers. Read and mutation limits are 30 and 10 per minute per account respectively.

| Milestone | Files under `server/` |
| --- | --- |
| 6.4 model and authoring | `src/models/placementTrack.model.js`, `src/models/problem.model.js`, `src/validators/placementTrack.validator.js`, `src/services/tracks/admin.js` |
| 6.4 API | `src/controllers/adminTrack.controller.js`, `src/routes/adminTrack.routes.js`, `src/app.js`, `src/middleware/rateLimiter.js` |
| 6.4 seed and tests | `scripts/seed-placement-tracks.js`, `scripts/data/seed-tracks.js`, `package.json`, `tests/placementTrack.test.js`, `tests/placementTrackIntegration.test.js` |
| 6.5 model, progress and recommendation | `src/models/studentTrackEnrollment.model.js`, `src/models/user.model.js`, `src/services/tracks/enrollments.js`, `src/services/tracks/recommendations.js`, `src/services/analytics/recommendations.js` |
| 6.5 API and tests | `src/validators/enrollment.validator.js`, `src/routes/studentTrack.routes.js`, `src/controllers/studentTrack.controller.js`, `src/app.js`, `src/utils/analyticsDates.js`, `tests/trackRecommendations.test.js`, `tests/enrollmentIntegration.test.js` |

Publication validates the complete curriculum and acquires conditional problem writes in ascending ID order in one transaction with the track status change. An archive that wins first causes validation to reject the publication. If publication wins first, subsequent catalog reads must still check availability. This requires a MongoDB replica set. No judge execution is involved.

## Explicit starter seed

Use the existing local environment and a catalog containing the three published Java starter problems. Run a read-only preview before choosing to insert the curriculum.

```powershell
npm.cmd --prefix server run seed:placement-tracks -- --dry-run
npm.cmd --prefix server run seed:placement-tracks -- --admin-email <existing-admin-email>
```

The preview connects to the configured database and reports missing/invalid slugs, existing tracks and proposed insertions. It performs no writes. The insert requires an existing active admin and publishes only the validated DSA Foundations curriculum in a transaction. A conflicting existing slug is skipped, including an administrator-edited track. No reset or startup seeding occurs.

## Testing

Follow the [disposable replica-set setup](ANALYTICS_METHODOLOGY.md#run-the-isolated-mongodb-integration-suites). Set `CODECAMPUS_TEST_MONGO_PORT` to its actual loopback primary port, then run `npm.cmd --prefix server test -- tests/placementTrack.test.js tests/placementTrackIntegration.test.js --disableConsoleIntercept`. See the [progress record](PROGRESS.md#milestone-64--administrator-placement-tracks) for observed counts and query evidence. Atlas and manual Postman checks remain environment-specific.

## Student discovery and enrollment (6.5)

Active students can browse published tracks, request up to five recommendations, and enroll explicitly. A unique student/track pair preserves the original curriculum, including safe problem labels. Enrollment locks the published track version with a conditional write and inserts its snapshot transactionally. Repeat enrollment returns the existing record. PATCH uses the enrollment's version to change status, target date or primary selection. A single private User pointer, updated in the same transaction, preserves one active primary enrollment. Snapshots and existing progress survive track edits, archive, pause and leave.

The progress query batches eligible first completions and availability across the page. Required problems define required progress, optional work has separate counts, and unavailable requirements retain their place. The completion time is the later of enrollment and the latest required first completion. The recommendation candidate set is bounded to 100 published tracks with at most five returned, using a single analytics breakdown and batched completion/catalog reads.

Test using `npm.cmd --prefix server test -- tests/enrollmentIntegration.test.js tests/trackRecommendations.test.js --disableConsoleIntercept` with the disposable port. [Checkpoint B evidence](PROGRESS.md#milestone-65--student-placement-enrollment-and-progress)

The final audit verified the complete lifecycle and immutable version snapshots through the production browser and Newman, along with batched progress, concurrent primary selection and the separation of official completion and conceptual-review activity. [Milestone 6.8 results and query costs](PHASE_6_AUDIT.md).
