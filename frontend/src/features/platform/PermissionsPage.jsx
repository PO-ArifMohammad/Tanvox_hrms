import { useQuery } from '@tanstack/react-query';
import '../../components/DataTable.css';
import Page from '../../components/Page';
import { Card, SectionLabel } from '../../components/Primitives';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { NAV_ITEMS } from '../../app/navigation';

/** "payroll.approve" → ["Payroll", "approve"] */
const split = (p) => {
  const [group, ...rest] = p.split('.');
  return [group.charAt(0).toUpperCase() + group.slice(1), rest.join('.').replace(/_/g, ' ')];
};

export default function PermissionsPage() {
  const roles = useQuery({ queryKey: ['access', 'roles'], queryFn: () => api.get('/access/roles'), staleTime: Infinity });
  const catalog = useQuery({ queryKey: ['access', 'catalog'], queryFn: () => api.get('/access/catalog'), staleTime: Infinity });
  return (
    <Page title="Roles & permissions" eyebrow="Fixed role model — enforced by the API">
      <QueryState query={roles}>
        {(rs) => (
          <>
            <div className="stat-grid">
              {rs.map((r) => (
                <Card key={r.role} className="card-pad">
                  <SectionLabel index={String(r.rank)}>{r.label}</SectionLabel>
                  <p className="muted" style={{ margin: 0 }}>{r.scope}</p>
                  <p style={{ marginBottom: 0, fontSize: 12 }}><strong>{r.permissions.length}</strong> permissions · <strong>{r.screens.length}</strong> screens</p>
                </Card>
              ))}
            </div>
            <QueryState query={catalog}>
              {(perms) => {
                let lastGroup = null;
                return (
                  <div className="data-table-wrap">
                    <table className="data-table matrix">
                      <thead>
                        <tr><th>Area</th><th>Permission</th>{rs.map((r) => <th key={r.role} className="is-role">{r.label}</th>)}</tr>
                      </thead>
                      <tbody>
                        {perms.map((p) => {
                          const [group, action] = split(p);
                          const show = group !== lastGroup;
                          lastGroup = group;
                          return (
                            <tr key={p}>
                              <td>{show ? <strong>{group}</strong> : ''}</td>
                              <td className="mono" title={p}>{action}</td>
                              {rs.map((r) => (r.permissions.includes(p)
                                ? <td key={r.role} className="is-yes">●</td>
                                : <td key={r.role} className="is-no">·</td>))}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              }}
            </QueryState>
            <div style={{ height: 24 }} />
            <SectionLabel index="§">Screens by role</SectionLabel>
            <div className="data-table-wrap">
              <table className="data-table matrix">
                <thead><tr><th>Screen</th>{rs.map((r) => <th key={r.role} className="is-role">{r.label}</th>)}</tr></thead>
                <tbody>
                  {[...new Set(rs.flatMap((r) => r.screens))].map((s) => (
                    <tr key={s}>
                      <td>{NAV_ITEMS[s]?.label ?? s}</td>
                      {rs.map((r) => (r.screens.includes(s) ? <td key={r.role} className="is-yes">●</td> : <td key={r.role} className="is-no">·</td>))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </QueryState>
    </Page>
  );
}
