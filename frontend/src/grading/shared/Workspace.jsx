import React from 'react';
import Icon from './Icon';
import { Avatar } from './ui';
import { useAuth } from '../auth/AuthContext';

/**
 * Role workspace frame: sidebar navigation + scrollable content.
 * nav: [{ key, label, icon, badge? }]
 */
export default function Workspace({ roleLabel, nav, active, onNavigate, children }) {
  const { user, signOut } = useAuth();

  return (
    <div className="g-workspace">
      <aside className="g-sidebar">
        <div className="g-sidebar-brand">
          <span className="g-sidebar-logo"><Icon name="award" size={16} /></span>
          <span>
            <strong>Homework Grader</strong>
            <small>{roleLabel}</small>
          </span>
        </div>

        <nav className="g-nav">
          {nav.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`g-nav-item ${active === item.key ? 'is-active' : ''}`}
              onClick={() => onNavigate(item.key)}
              aria-current={active === item.key ? 'page' : undefined}
            >
              <Icon name={item.icon} size={16} />
              <span>{item.label}</span>
              {item.badge > 0 && <span className="g-nav-badge">{item.badge}</span>}
            </button>
          ))}
        </nav>

        <div className="g-sidebar-user">
          <Avatar name={user.full_name} size={34} />
          <div className="g-sidebar-user-meta">
            <strong>{user.full_name}</strong>
            <small>{user.email}</small>
          </div>
          <button type="button" className="g-icon-btn" onClick={signOut} title="Sign out" aria-label="Sign out">
            <Icon name="logout" size={16} />
          </button>
        </div>
      </aside>

      <main className="g-main">
        <div className="g-main-inner">{children}</div>
      </main>
    </div>
  );
}
