import { LogOut, UserCircle } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { NAV_ITEMS } from '../app/navigation';
import { useAuth } from '../auth/auth-context';
import { initials } from '../lib/format';
import './Sidebar.css';

export default function Sidebar({ open, onNavigate }) {
  const { user, company, nav, logout } = useAuth();
  if (!user) return null;

  const sections = [];
  for (const key of nav) {
    const item = NAV_ITEMS[key];
    if (!item) continue;
    let section = sections.find((s) => s.name === item.section);
    if (!section) sections.push((section = { name: item.section, items: [] }));
    section.items.push({ key, ...item });
  }

  return (
    <aside className={`sidebar ${open ? 'is-open' : ''}`} aria-label="Main navigation">
      <div className="sidebar__brand">
        <span className="sidebar__brand-mark">H</span>
        <div className="sidebar__brand-text">
          <strong>HRM Portal</strong>
          <span>{company?.name ?? 'Platform administration'}</span>
        </div>
      </div>

      <NavLink to="/profile" className="id-card" onClick={onNavigate} title="View your profile">
        <div className="id-card__top">
          <div className="id-card__photo">{initials(user.name)}</div>
          <div className="id-card__meta">
            <span className="id-card__name">{user.name}</span>
            <span className="id-card__designation">{user.employee?.designation ?? user.email}</span>
          </div>
        </div>
        <div className="id-card__perforation" aria-hidden="true" />
        <div className="id-card__role">
          <span className="id-card__role-label">Access Level{user.employee?.code && <span className="id-card__id">{user.employee.code}</span>}</span>
          <span className="id-card__role-value">{user.roleLabel}</span>
        </div>
      </NavLink>

      <nav className="sidebar__nav">
        {sections.map((s) => (
          <div key={s.name} className="sidebar__section">
            <span className="sidebar__nav-heading">{s.name}</span>
            {s.items.map(({ key, path, label, icon: Icon }) => (
              <NavLink key={key} to={path} onClick={onNavigate} className={({ isActive }) => `sidebar__link${isActive ? ' is-active' : ''}`}>
                <Icon size={16} strokeWidth={2} />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar__footer">
        <NavLink to="/profile" onClick={onNavigate} className="sidebar__logout"><UserCircle size={15} /> <span>My profile</span></NavLink>
        <button className="sidebar__logout" onClick={logout}><LogOut size={15} strokeWidth={2} /><span>Sign out</span></button>
      </div>
    </aside>
  );
}
