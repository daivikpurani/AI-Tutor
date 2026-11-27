import React from 'react';
import Icon from './Icon';
import { formatScore, initials, scoreTone } from './format';

export function PageHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <header className="g-page-header">
      <div>
        {eyebrow && <div className="g-eyebrow">{eyebrow}</div>}
        <h1 className="g-title">{title}</h1>
        {subtitle && <p className="g-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="g-page-actions">{actions}</div>}
    </header>
  );
}

export function Card({ title, icon, actions, className = '', children }) {
  return (
    <section className={`g-card ${className}`}>
      {(title || actions) && (
        <div className="g-card-head">
          {title && (
            <h2 className="g-card-title">
              {icon && <Icon name={icon} size={15} />}
              {title}
            </h2>
          )}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/** tone: neutral | accent | good | ok | low | info | muted | ai */
export function Pill({ tone = 'neutral', icon, children, title }) {
  return (
    <span className={`g-pill g-pill--${tone}`} title={title}>
      {icon && <Icon name={icon} size={12} />}
      {children}
    </span>
  );
}

export function Avatar({ name, size = 32 }) {
  // Stable hue per name so each person keeps their colour across screens.
  const hue = [...(name || '?')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return (
    <span
      className="g-avatar"
      style={{ width: size, height: size, fontSize: size * 0.38, '--avatar-hue': hue }}
      aria-hidden="true"
    >
      {initials(name) || '?'}
    </span>
  );
}

export function StatTile({ icon, label, value, hint, tone = 'neutral' }) {
  return (
    <div className={`g-stat g-stat--${tone}`}>
      <div className="g-stat-icon"><Icon name={icon} size={18} /></div>
      <div>
        <div className="g-stat-value">{value}</div>
        <div className="g-stat-label">{label}</div>
        {hint && <div className="g-stat-hint">{hint}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ icon = 'inbox', title, children, action }) {
  return (
    <div className="g-empty">
      <div className="g-empty-icon"><Icon name={icon} size={22} /></div>
      <div className="g-empty-title">{title}</div>
      {children && <div className="g-empty-body">{children}</div>}
      {action && <div className="g-empty-action">{action}</div>}
    </div>
  );
}

export function Spinner({ size = 16 }) {
  return <span className="g-spinner" style={{ width: size, height: size }} aria-label="Loading" />;
}

export function Loading({ label = 'Loading…' }) {
  return (
    <div className="g-loading">
      <Spinner /> {label}
    </div>
  );
}

export function Alert({ tone = 'error', children, onDismiss }) {
  if (!children) return null;
  return (
    <div className={`g-alert g-alert--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon name={tone === 'error' ? 'alert' : 'checkCircle'} size={15} />
      <div className="g-alert-body">{children}</div>
      {onDismiss && (
        <button type="button" className="g-icon-btn" onClick={onDismiss} aria-label="Dismiss">
          <Icon name="x" size={14} />
        </button>
      )}
    </div>
  );
}

export function Button({ variant = 'primary', icon, loading, disabled, children, className = '', ...props }) {
  return (
    <button type="button" className={`g-btn g-btn--${variant} ${className}`} {...props} disabled={loading || disabled}>
      {loading ? <Spinner size={14} /> : icon && <Icon name={icon} size={15} />}
      {children}
    </button>
  );
}

export function ProgressBar({ value, max, tone = 'accent' }) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className={`g-progress g-progress--${tone}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Circular score gauge; shows "—" when there is no score. */
export function ScoreRing({ score, maxScore, percentage, letter, size = 96, label }) {
  const pct = percentage ?? (maxScore ? (score / maxScore) * 100 : null);
  const stroke = size >= 80 ? 8 : 6;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = pct === null ? 0 : (Math.max(0, Math.min(100, pct)) / 100) * circumference;

  return (
    <div className={`g-ring g-ring--${scoreTone(pct)}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle className="g-ring-track" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} />
        <circle
          className="g-ring-value"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          strokeDasharray={`${dash} ${circumference}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="g-ring-center">
        {letter && <span className="g-ring-letter">{letter}</span>}
        <span className="g-ring-score">
          {formatScore(score)}
          {maxScore !== undefined && <small>/{formatScore(maxScore)}</small>}
        </span>
        {label && <span className="g-ring-label">{label}</span>}
      </div>
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="g-toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="g-toggle-track"><span /></span>
      <span>
        <span className="g-toggle-label">{label}</span>
        {hint && <span className="g-toggle-hint">{hint}</span>}
      </span>
    </label>
  );
}

export function Field({ label, hint, children, optional }) {
  return (
    <label className="g-field">
      <span className="g-field-label">
        {label}
        {optional && <span className="g-optional">optional</span>}
      </span>
      {children}
      {hint && <span className="g-field-hint">{hint}</span>}
    </label>
  );
}
