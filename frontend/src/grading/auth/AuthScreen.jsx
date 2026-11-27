import React, { useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { fetchDemoAccounts } from '../api';
import Icon from '../shared/Icon';
import { Alert, Avatar, Button, Field, Pill } from '../shared/ui';

const EMPTY_SIGNUP = { role: 'student', first_name: '', last_name: '', email: '', sfsu_id: '', password: '' };

const FEATURES = [
  { icon: 'sparkles', title: 'Practice before you submit', text: 'Students get question-by-question AI feedback grounded in the course materials.' },
  { icon: 'clipboard', title: 'Grade with a head start', text: 'Every submission arrives with an AI assessment, flags and a draft comment.' },
  { icon: 'lock', title: 'The professor decides', text: 'Nothing reaches a student until the professor reviews and releases it.' },
];

function DemoAccounts({ onPick, busyEmail }) {
  const [demo, setDemo] = useState(null);
  useEffect(() => { fetchDemoAccounts().then(setDemo).catch(() => setDemo(null)); }, []);
  if (!demo?.accounts?.length) return null;

  return (
    <div className="g-demo">
      <div className="g-divider"><span>Demo accounts</span></div>
      <ul className="g-demo-list">
        {demo.accounts.map((a) => (
          <li key={a.email}>
            <button type="button" className="g-demo-account" onClick={() => onPick(a.email, demo.password)} disabled={!!busyEmail}>
              <Avatar name={a.full_name} size={30} />
              <span className="g-demo-meta">
                <span className="g-demo-name">{a.full_name}</span>
                <span className="g-demo-context">{a.context || 'No courses yet'}</span>
              </span>
              <Pill tone={a.role === 'professor' ? 'accent' : 'info'}>{a.role === 'professor' ? 'Professor' : 'Student'}</Pill>
              <Icon name={busyEmail === a.email ? 'clock' : 'arrowRight'} size={14} className="g-demo-go" />
            </button>
          </li>
        ))}
      </ul>
      <p className="g-demo-hint">All demo accounts use the password <code>{demo.password}</code>.</p>
    </div>
  );
}

export default function AuthScreen() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState('signin');
  const [credentials, setCredentials] = useState({ email: '', password: '' });
  const [signup, setSignup] = useState(EMPTY_SIGNUP);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  async function run(key, action) {
    setBusy(key);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err.message);
      setBusy(null);
    }
  }

  const setField = (key) => (e) => setSignup({ ...signup, [key]: e.target.value });
  const isProfessor = signup.role === 'professor';

  return (
    <div className="g-auth">
      <aside className="g-auth-brand">
        <div className="g-auth-logo"><Icon name="award" size={22} /></div>
        <h1>AI Homework Grader</h1>
        <p>Feedback that helps students learn, and grading that keeps the professor in control.</p>
        <ul className="g-auth-features">
          {FEATURES.map((f) => (
            <li key={f.title}>
              <span className="g-auth-feature-icon"><Icon name={f.icon} size={16} /></span>
              <span>
                <strong>{f.title}</strong>
                {f.text}
              </span>
            </li>
          ))}
        </ul>
      </aside>

      <main className="g-auth-panel">
        <div className="g-auth-card">
          <div className="g-segmented" role="tablist">
            {[['signin', 'Sign in'], ['signup', 'Create account']].map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={mode === key}
                className={mode === key ? 'is-active' : ''}
                onClick={() => { setMode(key); setError(null); }}
              >
                {label}
              </button>
            ))}
          </div>

          <Alert onDismiss={() => setError(null)}>{error}</Alert>

          {mode === 'signin' ? (
            <>
              <form
                className="g-form"
                onSubmit={(e) => { e.preventDefault(); run('form', () => signIn(credentials.email, credentials.password)); }}
              >
                <Field label="Email">
                  <input
                    type="email"
                    autoComplete="email"
                    value={credentials.email}
                    onChange={(e) => setCredentials({ ...credentials, email: e.target.value })}
                    placeholder="you@sfsu.edu"
                    required
                  />
                </Field>
                <Field label="Password">
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={credentials.password}
                    onChange={(e) => setCredentials({ ...credentials, password: e.target.value })}
                    required
                  />
                </Field>
                <Button type="submit" className="g-btn--block" loading={busy === 'form'}>Sign in</Button>
              </form>
              <DemoAccounts busyEmail={busy} onPick={(email, password) => run(email, () => signIn(email, password))} />
            </>
          ) : (
            <form className="g-form" onSubmit={(e) => { e.preventDefault(); run('form', () => signUp(signup)); }}>
              <div className="g-role-picker">
                {[
                  ['student', 'Student', 'Submit homework and get AI feedback'],
                  ['professor', 'Professor', 'Create assignments and release grades'],
                ].map(([role, label, text]) => (
                  <button
                    key={role}
                    type="button"
                    className={`g-role ${signup.role === role ? 'is-active' : ''}`}
                    onClick={() => setSignup({ ...signup, role })}
                    aria-pressed={signup.role === role}
                  >
                    <Icon name={role === 'professor' ? 'award' : 'book'} size={18} />
                    <strong>{label}</strong>
                    <span>{text}</span>
                  </button>
                ))}
              </div>
              <div className="g-form-row">
                <Field label="First name"><input value={signup.first_name} onChange={setField('first_name')} autoComplete="given-name" required /></Field>
                <Field label="Last name"><input value={signup.last_name} onChange={setField('last_name')} autoComplete="family-name" required /></Field>
              </div>
              <Field label={isProfessor ? 'University email' : 'Student email'}>
                <input
                  type="email"
                  value={signup.email}
                  onChange={setField('email')}
                  placeholder={isProfessor ? 'you@sfsu.edu' : 'you@mail.sfsu.edu'}
                  autoComplete="email"
                  required
                />
              </Field>
              <Field label="SF State ID">
                <input value={signup.sfsu_id} onChange={setField('sfsu_id')} placeholder="e.g. 921234567" required />
              </Field>
              <Field label="Password" hint="At least 8 characters.">
                <input type="password" value={signup.password} onChange={setField('password')} autoComplete="new-password" minLength={8} required />
              </Field>
              <p className="g-auth-note">
                <Icon name="users" size={13} />
                {isProfessor
                  ? 'A moderator assigns your course sections after you sign up.'
                  : 'A moderator enrolls you in your classes after you sign up.'}
              </p>
              <Button type="submit" className="g-btn--block" loading={busy === 'form'}>
                Create {isProfessor ? 'professor' : 'student'} account
              </Button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
