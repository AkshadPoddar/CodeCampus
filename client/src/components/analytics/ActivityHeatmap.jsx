import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Flame } from 'lucide-react';
import { activityLabel, calendarLabel } from '../../utils/analytics.js';

const monthFormat = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' });
const directions = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };

export function ActivityHeatmap({ days, streaks, thresholds, timezone }) {
  const lastIndex = days.length - 1;
  const [focused, setFocused] = useState(lastIndex);
  const [hovered, setHovered] = useState(null);
  const grid = useRef(null);
  const firstDate = new Date(`${days[0].date}T00:00:00Z`);
  const offset = (firstDate.getUTCDay() + 6) % 7;
  const weeks = Math.ceil((days.length + offset) / 7);
  const column = (index) => Math.floor((index + offset) / 7) + 1;
  const activeDay = days[hovered ?? focused];

  useEffect(() => {
    if (grid.current) grid.current.scrollLeft = grid.current.scrollWidth;
  }, []);

  function moveFocus(event, index) {
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? lastIndex : index + directions[event.key];
    if (!Number.isFinite(next)) return;
    event.preventDefault();
    const destination = Math.max(0, Math.min(lastIndex, next));
    grid.current.querySelector(`[data-day-index="${destination}"]`)?.focus();
  }

  return <section className="analytics-panel analytics-heatmap" id="activity" aria-labelledby="activity-title">
    <div className="analytics-section-header">
      <div><h2 id="activity-title"><CalendarDays aria-hidden="true" size={19} /> Coding activity</h2>
        <p>Eligible submissions over the last {days.length} days · {timezone}</p></div>
      <div className="analytics-streaks">
        <span><Flame size={16} aria-hidden="true" /> <strong>{streaks.currentStreak}</strong> current</span>
        <span><strong>{streaks.longestStreak}</strong> longest</span>
        <span><strong>{streaks.activeDays}</strong> lifetime active days</span>
      </div>
    </div>
    <p className="sr-only" id="activity-keys">Use arrow keys to move through dates, Home for the earliest day, and End for today.</p>
    <div className="analytics-heatmap-scroll" ref={grid} role="group" aria-label="Daily submissions" aria-describedby="activity-keys">
      <div className="analytics-heatmap-inner" style={{ '--weeks': weeks }}>
        <div className="analytics-heatmap-months" aria-hidden="true">
          {days.map(({ date }, index) => date.endsWith('-01') && <span key={date} style={{ gridColumn: column(index) }}>
            {monthFormat.format(new Date(`${date}T00:00:00Z`))}
          </span>)}
        </div>
        <div className="analytics-heatmap-weekdays" aria-hidden="true"><span>Mon</span><span>Wed</span><span>Fri</span></div>
        <div className="analytics-heatmap-days">
          {days.map((day, index) => {
            const label = activityLabel(day);
            return <button key={day.date} aria-label={label} title={label}
              type="button" data-day-index={index} className={`analytics-heat-${day.level}`}
              tabIndex={focused === index ? 0 : -1} style={{ gridColumn: column(index), gridRow: (index + offset) % 7 + 1 }}
              onFocus={() => { setHovered(null); setFocused(index); }} onClick={() => setFocused(index)}
              onMouseEnter={() => setHovered(index)} onMouseLeave={() => setHovered(null)}
              onKeyDown={(event) => moveFocus(event, index)} />;
          })}
        </div>
      </div>
    </div>
    <div className="analytics-heatmap-footer">
      <p className="analytics-day-detail">{activityLabel(activeDay)}</p>
      <ul className="analytics-heatmap-legend" aria-label="Activity intensity">
        {['0', ...thresholds.map((minimum, index) => thresholds[index + 1] ? `${minimum}–${thresholds[index + 1] - 1}` : `${minimum}+`)]
          .map((label, index) => <li key={label}><span className={`analytics-heat-${index}`} />{label}</li>)}
      </ul>
    </div>
    {streaks.lastActiveDate && <p className="analytics-muted">Last active {calendarLabel(streaks.lastActiveDate)}</p>}
  </section>;
}
