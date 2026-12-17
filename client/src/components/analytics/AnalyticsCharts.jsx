import { CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { calendarLabel } from '../../utils/analytics.js';

const gridColor = '#303e34';
const axisColor = '#b6c6ba';
const tooltipStyle = { background: '#15231b', borderColor: '#415747', borderRadius: 8 };
const tickDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const trendSeries = {
  submissions: [['successes', 'Successful', '#a5dda9'], ['unsuccessful', 'Unsuccessful', '#eea39a'], ['firstTimeCompletions', 'First completions', '#e6c582']],
  accuracy: [['accuracy', 'Practice accuracy', '#a5dda9']],
  cumulative: [['cumulativeCompletions', 'Total completed', '#a5dda9']],
};

export function TrendChart({ data, mode }) {
  const isAccuracy = mode === 'accuracy';
  return <div className="analytics-chart">
    <ResponsiveContainer width="100%" height={250} minWidth={0}>
      <LineChart data={data} accessibilityLayer={false} margin={{ top: 8, right: 14, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={gridColor} vertical={false} />
        <XAxis dataKey="date" stroke={axisColor} tickLine={false} minTickGap={28}
          tickFormatter={(value) => tickDate.format(new Date(`${value}T00:00:00Z`))} />
        <YAxis width={isAccuracy ? 48 : 32} stroke={axisColor} allowDecimals={false} domain={isAccuracy ? [0, 100] : [0, 'auto']}
          tickFormatter={isAccuracy ? (value) => `${value}%` : undefined} />
        <Tooltip contentStyle={tooltipStyle} labelFormatter={calendarLabel}
          formatter={(value) => isAccuracy ? `${Number(value).toFixed(1)}%` : value} />
        {trendSeries[mode].map(([key, label, stroke]) => <Line key={key} dataKey={key} name={label} stroke={stroke}
          strokeWidth={2} strokeDasharray={key === 'firstTimeCompletions' ? '4 3' : undefined}
          dot={isAccuracy ? { r: 2 } : false} connectNulls={false} isAnimationActive={false} />)}
      </LineChart>
    </ResponsiveContainer>
    {mode === 'submissions' && <ul className="analytics-chart-legend">
      {trendSeries.submissions.map(([key, label, color]) => <li key={key}><span style={{ backgroundColor: color }} />{label}</li>)}
    </ul>}
  </div>;
}

export function VerdictChart({ distribution }) {
  return <div className="analytics-verdict-chart" aria-hidden="true">
    <ResponsiveContainer width="100%" height={155} minWidth={0}>
      <PieChart accessibilityLayer={false}><Pie data={distribution} dataKey="count" nameKey="label" innerRadius="65%" outerRadius="91%"
        paddingAngle={distribution.length > 1 ? 3 : 0} stroke="none" isAnimationActive={false}>
        {distribution.map(({ verdict, color }) => <Cell key={verdict} fill={color} />)}
      </Pie></PieChart>
    </ResponsiveContainer>
  </div>;
}
