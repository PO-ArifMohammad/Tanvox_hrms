/** Starting configuration for a newly registered company. HR can change all of it. */
export const DEFAULT_DEPARTMENTS = [
  { name: 'Engineering', code: 'ENG' },
  { name: 'HR', code: 'HR' },
  { name: 'Finance', code: 'FIN' },
  { name: 'Operations', code: 'OPS' },
  { name: 'Sales', code: 'SAL' },
  { name: 'Marketing', code: 'MKT' },
  { name: 'Business Development', code: 'BD' },
  { name: 'Design', code: 'DES' },
  { name: 'Management', code: 'MGT' },
  { name: 'Production', code: 'PRD' },
];

export const DEFAULT_DESIGNATIONS = [
  'Chief Executive Officer', 'Chief Financial Officer', 'Chief Operating Officer', 'Chief Technology Officer', 'Chief Information Officer',
  'Project Manager', 'Project Lead', 'Team Lead', 'Production Officer',
  'HR Manager', 'Software Engineer', 'Senior Software Engineer', 'Product Designer', 'Financial Analyst',
  'Operations Lead', 'Account Executive', 'Intern',
  'Business Development Manager', 'Business Development Executive', 'Marketing Executive', 'Digital Marketing Executive', 'Sales Executive',
];

/** National holidays that are fixed on the Gregorian calendar. Festival holidays vary by year/state — HR adds them. */
export function nationalHolidays(year: number) {
  return [
    { date: `${year}-01-26`, name: 'Republic Day' },
    { date: `${year}-05-01`, name: 'Labour Day / Maharashtra Day' },
    { date: `${year}-08-15`, name: 'Independence Day' },
    { date: `${year}-10-02`, name: 'Gandhi Jayanti' },
    { date: `${year}-12-25`, name: 'Christmas' },
  ];
}
