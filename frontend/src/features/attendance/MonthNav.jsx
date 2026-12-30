import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MONTHS } from '../../lib/format';

export default function MonthNav({ m }) {
  return (
    <div className="month-nav">
      <button className="btn btn--ghost btn--sm" onClick={() => m.shift(-1)} aria-label="Previous month"><ChevronLeft size={14} /></button>
      <strong>{MONTHS[m.month - 1]} {m.year}</strong>
      <button className="btn btn--ghost btn--sm" onClick={() => m.shift(1)} disabled={m.isCurrent} aria-label="Next month"><ChevronRight size={14} /></button>
    </div>
  );
}
