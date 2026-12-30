import StatusStamp from '../../components/StatusStamp';
import { date } from '../../lib/format';

export const range = (r) => (r.fromDate === r.toDate ? date(r.fromDate) : `${date(r.fromDate)} → ${date(r.toDate)}`);

export const days = (r) => (r.halfDay ? '½ day' : `${r.days} day${r.days === 1 ? '' : 's'}`);

export const stageOrStatus = (r) => <StatusStamp status={r.status === 'PENDING' ? r.stage : r.status} />;
