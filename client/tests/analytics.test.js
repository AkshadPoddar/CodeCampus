import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { installAuthInterceptors, protectedApi } from '../src/services/api.js';
import { readProblemData } from '../src/services/problemService.js';
import { activityLabel, calendarLabel, percent, summarizeTrend, verdictLabel } from '../src/utils/analytics.js';

const day = '2026-12-16';
const user = { id: 'a', fullName: 'Ada Student', role: 'student' };
const colors = [1, 3, 6, 10];
const noData = {
  overview: {
    completedProblems: 0, attemptedProblems: 0, eligibleSubmissions: 0, successfulSubmissions: 0, unsuccessfulSubmissions: 0,
    practiceAccuracy: null, lifetimeCompletedByDifficulty: { easy: 0, medium: 0, hard: 0 },
    outputBasedCompletedProblems: 0, verifiedCompletedProblems: 0,
  },
  difficulty: ['easy', 'medium', 'hard'].map((difficulty) => ({
    difficulty, availableProblems: 0, completedProblems: 0, remainingProblems: 0, completionPercentage: null,
  })),
  topics: [{
    topic: 'arrays', label: 'Arrays', status: 'insufficient-data', eligibleSubmissions: 1, attemptedProblems: 1,
    score: null, accuracy: null, confidence: 'low', coverage: null, reasons: ['Collect more evidence.'],
  }],
  topicAssessment: {
    strongest: null, weakest: null, recentDays: 30, evidence: { problems: 3, attempts: 5 },
    groups: { strong: [], proficient: [], weak: [], 'needs-improvement': [], 'insufficient-data': ['arrays'], 'not-started': [] },
  },
  readiness: {
    score: null, status: 'insufficient-data', confidence: 'low', evidence: { assessedTopics: 0 },
    assessmentCoverage: { assessedTopics: 0, availableTopics: 1 }, suggestions: ['Practice one problem today.'], methodologyVersion: '1',
    components: { topicCompetency: null, practiceAccuracy: null, difficultyProgress: null, consistency: 0, practiceBreadth: null },
    weights: { topicCompetency: .3, practiceAccuracy: .25, difficultyProgress: .2, consistency: .15, practiceBreadth: .1 },
    disclaimer: 'This indicator reflects your CodeCampus practice data. It does not predict hiring outcomes.',
  },
  recommendations: [],
};
const history = {
  heatmap: [{ date: day, attempts: 0, successes: 0, completedProblems: 0, level: 0 }],
  streaks: { currentStreak: 0, longestStreak: 0, activeDays: 0, lastActiveDate: null },
  heatmapThresholds: colors, timezone: 'Asia/Kolkata',
  trends: [{ date: day, attempts: 0, successes: 0, firstTimeCompletions: 0, accuracy: null }],
  verdicts: { total: 0, distribution: [], excluded: { infrastructure: 0 } }, recentActivity: [],
};
const recommendation = {
  problemId: 'p1', problemNumber: 1, title: 'Array Rotation', slug: 'array-rotation', difficulty: 'easy',
  topics: ['arrays'], targetTopic: 'arrays', previouslyAttempted: true, category: 'weak-topic-practice', reason: 'Arrays needs practice.',
};

test('display helpers preserve missing values, local calendar labels and verified verdict wording', () => {
  assert.equal(percent(null), '—');
  assert.equal(percent(0), '0%');
  assert.equal(percent(100 / 3), '33.3%');
  assert.match(calendarLabel(day), /16 Dec 2026/);
  assert.match(activityLabel(history.heatmap[0]), /0 eligible submissions · 0 successful/);
  assert.equal(verdictLabel('accepted'), 'Accepted (Verified)');
  assert.equal(verdictLabel('accepted_output_based'), 'Accepted (Output-based)');
  assert.deepEqual(summarizeTrend([...history.trends, { attempts: 3, successes: 2, firstTimeCompletions: 1 }]),
    { attempts: 3, successes: 2, completions: 1 });
});

test('analytics uses the current session and discards a cancelled response from the previous account', async () => {
  const originalAdapter = protectedApi.defaults.adapter;
  const controller = new AbortController();
  let session = { accessToken: 'alice-token', generation: 1 };
  let started;
  let release;
  const requestStarted = new Promise((resolve) => { started = resolve; });
  const oldResponse = new Promise((resolve) => { release = resolve; });
  const uninstall = installAuthInterceptors({ getAuth: () => session, refresh: async () => assert.fail('Unexpected refresh') });
  protectedApi.defaults.adapter = async (request) => {
    const olderAccount = request.headers.get('Authorization') === 'Bearer alice-token';
    assert.equal(request.url, '/student/analytics/overview');
    if (olderAccount) {
      started();
      await oldResponse;
    }
    return { status: 200, headers: {}, data: { data: { completedProblems: olderAccount ? 4 : 0 } } };
  };
  try {
    const pending = readProblemData('/student/analytics/overview', controller.signal);
    await requestStarted;
    controller.abort();
    session = { accessToken: 'bob-token', generation: 2 };
    const other = await readProblemData('/student/analytics/overview');
    release();
    assert.deepEqual(other, { completedProblems: 0 });
    await assert.rejects(pending, { code: 'ERR_CANCELED' });
  } finally {
    uninstall();
    protectedApi.defaults.adapter = originalAdapter;
  }
});

describe('student dashboard rendering', () => {
  let vite;
  let StudentDashboardContent;

  before(async () => {
    vite = await createServer({
      root: fileURLToPath(new URL('../', import.meta.url)), server: { middlewareMode: true, hmr: false, watch: null },
      optimizeDeps: { noDiscovery: true, include: [] },
    });
    ({ StudentDashboardContent } = await vite.ssrLoadModule('/src/pages/StudentDashboardPage.jsx'));
  });
  after(async () => vite?.close());

  function render(overview, activity) {
    return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(StudentDashboardContent, {
      user, overview, activity, refresh() {},
    })));
  }

  test('renders overview progress, chart placeholders and accessible heatmap and chart controls', () => {
    const overview = { ...noData, overview: { ...noData.overview, completedProblems: 2, attemptedProblems: 3,
      eligibleSubmissions: 5, successfulSubmissions: 4, unsuccessfulSubmissions: 1, practiceAccuracy: 80 } };
    const activity = { ...history, streaks: { currentStreak: 2, longestStreak: 5, activeDays: 8, lastActiveDate: day } };
    const markup = render({ data: overview }, { data: activity });
    for (const expected of [
      /Welcome, Ada Student/, /80%/, /3 unique problems attempted/, /2 days/, /5 days longest/,
      /Easy published catalog completion/, /Use arrow keys/, /Last 7 days/, /Last 90 days/, /No eligible submissions in this period/,
    ]) assert.match(markup, expected);
  });

  test('handles a new student and insufficient topic evidence', () => {
    const markup = render({ data: noData }, { data: history });
    for (const expected of [
      /Start with an Easy problem/, /No eligible submissions yet/, /Complete more problems to unlock personalized topic analysis/,
      /Collect more evidence/, /1 of 3 distinct problems/, /Insufficient practice data/, /does not predict hiring outcomes/,
      /No suitable unfinished problems/, /No official submissions yet/, /href="\/problems\?topic=arrays"/,
    ]) assert.match(markup, expected);
  });

  test('renders calibrated weakness scores with confidence, evidence, reasons, and topic-level guidance', () => {
    const topics = [
      {
        ...noData.topics[0], score: 39.99, displayScore: 39.9, status: 'weak', confidence: 'moderate',
        attemptedProblems: 3, eligibleSubmissions: 6, availableProblems: 4, publishedCompletedProblems: 1,
        evidenceRequirements: { attemptedProblems: 3, eligibleSubmissions: 5 },
        reasons: ['Recent practice accuracy is unavailable.'], improvementSuggestion: 'Revisit the fundamentals.',
      },
      {
        ...noData.topics[0], topic: 'graph', label: 'Graph', status: 'not-started',
        attemptedProblems: 0, eligibleSubmissions: 0, reasons: ['No eligible submissions yet.'],
      },
    ];
    const topicAssessment = {
      ...noData.topicAssessment, strongest: 'arrays', lowestAssessed: 'arrays',
      groups: { ...noData.topicAssessment.groups, weak: ['arrays'], 'insufficient-data': [], 'not-started': ['graph'] },
    };
    const markup = render({ data: { ...noData, topics, topicAssessment } }, { data: history });
    for (const expected of [
      /Lowest assessed topic/, />39\.9 \/ 100</, /Score<\/small>39\.9/, /Moderate/, /3 distinct problems · 6 eligible submissions/,
      /Recent practice accuracy is unavailable/, /Revisit the fundamentals/, /Not Started/, /Score<\/small>—/,
    ]) assert.match(markup, expected);
    assert.doesNotMatch(markup, /Score<\/small>40<|Score<\/small>0</);
  });

  test('uses existing problem and submission links and separates output-based practice', () => {
    const activities = { ...history, recentActivity: [{
      submissionId: 'submission-123', problemTitle: 'Array Rotation', problemSlug: 'array-rotation', difficulty: 'easy',
      verdict: 'accepted_output_based', gradingMethod: 'output_based', createdAt: '2026-12-16T10:00:00Z',
      practiceCompleted: true, reportedMetrics: { cpuTime: 0, memory: 123 },
    }] };
    const readiness = { ...noData.readiness, score: 65, status: 'progressing', confidence: 'moderate' };
    const markup = render({ data: { ...noData, readiness, recommendations: [recommendation] } }, { data: activities });
    for (const expected of [
      /href="\/problems\/array-rotation"/, /href="\/submissions\/submission-123"/, /Previously attempted/,
      /Accepted \(Output-based\)/, /Output-based practice/, /Practice completion/, /Reported CPU 0/, /65 \/ 100/, /Progressing/,
    ]) assert.match(markup, expected);
  });

  test('shows independent loading and retry states while keeping the successful section usable', () => {
    const markup = render({}, {});
    assert.match(markup, /aria-busy="true"/);
    assert.match(markup, /Loading coding activity and trends/);
    assert.match(markup, /Loading practice analytics and recommendations/);
    const partial = render({ data: noData }, { error: new Error('private database error'), retry() {} });
    assert.match(partial, /Could not load coding activity and trends/);
    assert.match(partial, />Retry</);
    assert.match(partial, /Difficulty progress/);
    assert.doesNotMatch(partial, /private database error/);
  });

  test('uses the same band-safe readiness value in the summary and details', () => {
    const readiness = { ...noData.readiness, score: 59.99, displayScore: 59.9, status: 'developing' };
    const markup = render({ data: { ...noData, readiness } }, { data: history });
    assert.match(markup, /<strong>59\.9<\/strong><small>Developing/);
    assert.match(markup, /<strong>59\.9 \/ 100 <span>Developing/);
    assert.doesNotMatch(markup, /<strong>60(?:<| \/ 100)/);
  });
});
