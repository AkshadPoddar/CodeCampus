import { lazy, Suspense } from 'react';
import './analyticsCharts.css';

function ChartFallback({ variant = 'verdict' }) {
  return <p className={`analytics-chart-empty analytics-chart-placeholder--${variant}`} role="status">Chart unavailable. The data summary is still available.</p>;
}

const TrendChart = lazy(() => import('./AnalyticsCharts.jsx').then(({ TrendChart }) => ({ default: TrendChart }))
  .catch(() => ({ default: ChartFallback })));
const VerdictChart = lazy(() => import('./AnalyticsCharts.jsx').then(({ VerdictChart }) => ({ default: VerdictChart }))
  .catch(() => ({ default: ChartFallback })));

function ChartLoading({ variant }) {
  return <p className={`analytics-chart-empty analytics-chart-placeholder--${variant}`} role="status">Loading chart…</p>;
}

export function LazyTrendChart(props) {
  return <Suspense fallback={<ChartLoading variant="trend" />}><TrendChart {...props} variant="trend" /></Suspense>;
}

export function LazyVerdictChart(props) {
  return <Suspense fallback={<ChartLoading variant="verdict" />}><VerdictChart {...props} /></Suspense>;
}
