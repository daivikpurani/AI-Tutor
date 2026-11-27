import React from 'react';
import { useAuth } from '../auth/AuthContext';
import { fetchMyAssignments, fetchMyCourses } from '../api';
import { useLoader } from '../shared/hooks';
import { dueInfo, formatDateTime, formatScore, greeting } from '../shared/format';
import Icon from '../shared/Icon';
import { Alert, EmptyState, Loading, PageHeader, Pill } from '../shared/ui';
import { PROGRESS, progressKey } from './progress';

const GROUPS = [
  { key: 'todo', title: 'To do', statuses: ['not_started', 'practiced'], empty: "You're all caught up." },
  { key: 'waiting', title: 'Waiting for your grade', statuses: ['submitted'] },
  { key: 'graded', title: 'Graded', statuses: ['graded'] },
  { key: 'closed', title: 'Closed', statuses: ['closed'] },
];

function AssignmentCard({ assignment: a, onOpen }) {
  const key = progressKey(a);
  const status = PROGRESS[key];
  const due = dueInfo(a.due_date);
  const { progress } = a;

  return (
    <button type="button" className={`g-task g-task--${key}`} onClick={() => onOpen(a.id)}>
      <div className="g-task-top">
        <span className="g-course-code">{a.section_code}</span>
        <Pill tone={status.tone} icon={status.icon}>{status.label}</Pill>
      </div>
      <h3>{a.title}</h3>
      <div className="g-task-meta">
        {key === 'graded' ? (
          <span className="g-task-grade">
            <strong>{formatScore(progress.score)}</strong>/{formatScore(a.max_score)}
            {progress.letter_grade && <em>{progress.letter_grade}</em>}
          </span>
        ) : key === 'submitted' ? (
          <span><Icon name="checkCircle" size={13} />Submitted {formatDateTime(progress.submitted_at)}</span>
        ) : (
          <span className={`g-due g-due--${due.tone}`}><Icon name="calendar" size={13} />{due.label}</span>
        )}
        <span>{formatScore(a.max_score)} pts</span>
      </div>
      <span className="g-task-go">
        {key === 'graded' ? 'See feedback' : key === 'submitted' ? 'View submission' : key === 'closed' ? 'View' : 'Start'}
        <Icon name="arrowRight" size={13} />
      </span>
    </button>
  );
}

export default function Home({ navigate }) {
  const { user } = useAuth();
  const courses = useLoader(fetchMyCourses, []);
  // Polled so a grade the professor releases appears without a reload.
  const assignments = useLoader(fetchMyAssignments, [], { pollMs: 6000 });

  const open = (id) => navigate(`assignment/${id}`);
  const grouped = GROUPS.map((g) => ({
    ...g,
    items: (assignments.data || []).filter((a) => g.statuses.includes(progressKey(a))),
  }));

  return (
    <>
      <PageHeader eyebrow={greeting()} title={user.first_name} subtitle="Your homework across all your classes." />
      <Alert>{assignments.error?.message || courses.error?.message}</Alert>

      {courses.data?.length > 0 && (
        <div className="g-course-strip">
          {courses.data.map((c) => (
            <div key={c.id} className="g-course-chip">
              <span className="g-course-code">{c.section_code}</span>
              <span>
                <strong>{c.course_name}</strong>
                <small>{c.professor_name} · {c.schedule}</small>
              </span>
            </div>
          ))}
        </div>
      )}

      {(assignments.loading && !assignments.data) || (courses.loading && !courses.data) ? <Loading /> : null}

      {courses.data?.length === 0 && (
        <EmptyState icon="users" title="You're not enrolled in any classes yet">
          Your course moderator enrolls you in your classes. Once they do, your assignments will appear here.
        </EmptyState>
      )}

      {courses.data?.length > 0 && assignments.data?.length === 0 && (
        <EmptyState icon="clipboard" title="No assignments posted yet">
          When your professor posts homework, it shows up here.
        </EmptyState>
      )}

      {assignments.data?.length > 0 && grouped.map((group) => (
        (group.items.length > 0 || group.empty) && (
          <section key={group.key} className="g-group">
            <h2 className="g-section-title">
              {group.title}
              <span className="g-count">{group.items.length}</span>
            </h2>
            {group.items.length === 0
              ? <p className="g-muted">{group.empty}</p>
              : (
                <div className="g-task-grid">
                  {group.items.map((a) => <AssignmentCard key={a.id} assignment={a} onOpen={open} />)}
                </div>
              )}
          </section>
        )
      ))}
    </>
  );
}
