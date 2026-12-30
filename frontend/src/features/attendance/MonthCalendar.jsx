import StatusStamp from '../../components/StatusStamp';
import { todayIso } from '../../lib/format';
import { label } from '../../lib/labels';

/** Days whose punches can be corrected. */
const CORRECTABLE = ['ABSENT', 'LATE', 'HALF_DAY', 'PRESENT'];

export default function MonthCalendar({ days, onPick }) {
  const first = new Date(`${days[0].date}T00:00:00Z`).getUTCDay();
  const blanks = Array.from({ length: first }, (_, i) => <div key={`b${i}`} className="att-day att-day--empty" />);
  return (
    <>
      <div className="att-calendar">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="att-calendar__dow">{d}</div>)}
        {blanks}
        {days.map((d) => {
          const clickable = onPick && (CORRECTABLE.includes(d.status) || (d.status === 'ON_LEAVE' && d.halfDayLeave)) && d.date <= todayIso();
          return (
            <button
              type="button"
              key={d.date}
              className={`att-day att-day--${d.status} ${clickable ? 'is-clickable' : ''}`}
              onClick={clickable ? () => onPick(d) : undefined}
              disabled={!clickable}
              title={d.holiday ?? label(d.status)}
            >
              <span className="att-day__num">{Number(d.date.slice(8))}</span>
              <span>{d.holiday ?? (d.status === 'UPCOMING' ? '' : label(d.status))}</span>
              {d.checkIn && <span className="att-day__hrs">{d.checkIn}–{d.checkOut ?? '…'}</span>}
            </button>
          );
        })}
      </div>
      <div className="att-legend">
        {['PRESENT', 'LATE', 'HALF_DAY', 'ABSENT', 'ON_LEAVE', 'HOLIDAY'].map((s) => <StatusStamp key={s} status={s} />)}
      </div>
    </>
  );
}
