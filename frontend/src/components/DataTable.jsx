import { ArrowDown, ArrowUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import './DataTable.css';
const ARIA_SORT = { asc: 'ascending', desc: 'descending' };

/** Clicking a column goes: ascending, descending, unsorted. */
function nextSort(sort, key) {
  if (sort?.key !== key) return { key, dir: 'asc' };
  return sort.dir === 'asc' ? { key, dir: 'desc' } : null;
}

/**
 * columns: [{ key, label, render?(row), mono?, align?, sortable?, sortValue?(row) }]
 * Sorting is client-side over the rows provided (server pagination sorts per page).
 */
export default function DataTable({ columns, rows, rowKey = 'id', onRowClick, empty = 'No records match the current filters.' }) {
  const [sort, setSort] = useState(null);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    const get = col?.sortValue ?? ((r) => r[sort.key]);
    return [...rows].sort((a, b) => {
      const x = get(a);
      const y = get(b);
      if (x === y) return 0;
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      return (x > y ? 1 : -1) * (sort.dir === 'asc' ? 1 : -1);
    });
  }, [rows, sort, columns]);

  const toggle = (key) => setSort((s) => nextSort(s, key));

  return (
    <div className="data-table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                style={{ textAlign: col.align || 'left' }}
                className={col.sortable ? 'is-sortable' : ''}
                onClick={col.sortable ? () => toggle(col.key) : undefined}
                aria-sort={sort?.key === col.key ? ARIA_SORT[sort.dir] : undefined}
              >
                {col.label}
                {sort?.key === col.key && (sort.dir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={row[rowKey]} onClick={onRowClick ? () => onRowClick(row) : undefined} className={onRowClick ? 'is-clickable' : ''}>
              {columns.map((col) => (
                <td key={col.key} style={{ textAlign: col.align || 'left' }} className={col.mono ? 'is-mono' : ''}>
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <div className="data-table__empty">{empty}</div>}
    </div>
  );
}
