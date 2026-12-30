import { useSearchParams } from 'react-router-dom';
import Page from '../../components/Page';
import { Tabs } from '../../components/ui/Controls';
import CompanyTab from './CompanyTab';
import WorkTab from './WorkTab';
import DepartmentsTab from './DepartmentsTab';
import DesignationsTab from './DesignationsTab';
import HolidaysTab from './HolidaysTab';
import LeaveTypesTab from './LeaveTypesTab';

const TABS = [
  { key: 'company', label: 'Company' },
  { key: 'work', label: 'Working hours' },
  { key: 'departments', label: 'Departments' },
  { key: 'designations', label: 'Designations' },
  { key: 'holidays', label: 'Holidays' },
  { key: 'leave', label: 'Leave types' },
];

/** Company settings, one tab per area. */
export default function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'company';
  return (
    <Page title="Settings" eyebrow="Company configuration">
      <Tabs active={tab} onChange={(t) => setParams({ tab: t })} tabs={TABS} />
      {tab === 'company' && <CompanyTab />}
      {tab === 'work' && <WorkTab />}
      {tab === 'departments' && <DepartmentsTab />}
      {tab === 'designations' && <DesignationsTab />}
      {tab === 'holidays' && <HolidaysTab />}
      {tab === 'leave' && <LeaveTypesTab />}
    </Page>
  );
}
