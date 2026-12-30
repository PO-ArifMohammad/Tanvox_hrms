import { useMemo, useState } from 'react';
import { Avatar } from '../../components/ui/Controls';
import { fullName } from '../../lib/format';
import './OrgChart.css';

function Node({ person, childrenOf, depth, onOpen }) {
  const kids = childrenOf.get(person.id) ?? [];
  const [open, setOpen] = useState(depth < 2);
  return (
    <li>
      <div className="org-node">
        <button className="org-node__card" onClick={() => onOpen?.(person)}>
          <Avatar name={fullName(person)} />
          <span className="org-node__text">
            <strong>{fullName(person)}</strong>
            <span>{person.designation?.name}</span>
            <span className="mono">{person.department?.name}</span>
          </span>
        </button>
        {kids.length > 0 && (
          <button className="org-node__toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            {open ? '−' : `+${kids.length}`}
          </button>
        )}
      </div>
      {open && kids.length > 0 && (
        <ul>
          {kids.map((k) => <Node key={k.id} person={k} childrenOf={childrenOf} depth={depth + 1} onOpen={onOpen} />)}
        </ul>
      )}
    </li>
  );
}

/** Builds the reporting tree from a flat list (id, managerId). People whose manager isn't in the list become roots. */
export default function OrgChart({ people, onOpen }) {
  const { roots, childrenOf } = useMemo(() => {
    const ids = new Set(people.map((p) => p.id));
    const map = new Map();
    const top = [];
    for (const p of people) {
      if (p.managerId && ids.has(p.managerId)) {
        if (!map.has(p.managerId)) map.set(p.managerId, []);
        map.get(p.managerId).push(p);
      } else top.push(p);
    }
    for (const list of map.values()) list.sort((a, b) => fullName(a).localeCompare(fullName(b)));
    return { roots: top, childrenOf: map };
  }, [people]);

  return (
    <div className="org-chart">
      <ul className="org-tree">
        {roots.map((r) => <Node key={r.id} person={r} childrenOf={childrenOf} depth={0} onOpen={onOpen} />)}
      </ul>
    </div>
  );
}
