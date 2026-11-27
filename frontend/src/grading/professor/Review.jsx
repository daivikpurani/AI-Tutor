import React, { useEffect, useMemo, useState } from 'react';
import { fetchAssignmentSubmissions, fetchAssignmentsForSection } from '../api';
import { useLoader } from '../shared/hooks';
import { dueInfo, formatScore } from '../shared/format';
import Icon from '../shared/Icon';
import { Alert, Avatar, EmptyState, Loading, PageHeader } from '../shared/ui';
import GradeSubmission from './GradeSubmission';
import ReviewStatus, { reviewState } from './ReviewStatus';
import SectionPicker from './SectionPicker';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'todo', label: 'To review', match: (s) => ['ready', 'assessing', 'failed'].includes(s) },
  { key: 'released', label: 'Released', match: (s) => s === 'released' },
  { key: 'missing', label: 'Missing', match: (s) => s === 'missing' },
];

function QueueRow({ row, active, onSelect }) {
  const { student, submission: s } = row;
  const score = s?.grade?.is_released ? s.grade.score : s?.ai_score;
  return (
    <li>
      <button
        type="button"
        className={`g-queue-row ${active ? 'is-active' : ''}`}
        onClick={() => s && onSelect(s.id)}
        disabled={!s}
      >
        <Avatar name={student.full_name} size={30} />
        <span className="g-queue-main">
          <strong>{student.full_name}</strong>
          <span className="g-queue-sub">
            <ReviewStatus submission={s} />
            {s?.attempt_number > 1 && <small>attempt {s.attempt_number}</small>}
            {s?.is_late && <small className="g-tone-low">late</small>}
          </span>
        </span>
        {score !== null && score !== undefined && (
          <span className="g-queue-score" title={s.grade?.is_released ? 'Released score' : 'AI suggested score'}>
            {!s.grade?.is_released && <Icon name="sparkles" size={11} />}
            {formatScore(score)}
          </span>
        )}
      </button>
    </li>
  );
}

export default function Review({ sections, sectionId, onSectionChange, assignmentId, submissionId, navigate, onGraded }) {
  const [filter, setFilter] = useState('all');
  const assignments = useLoader(
    () => fetchAssignmentsForSection(sectionId), [sectionId], { enabled: !!sectionId },
  );
  const roster = useLoader(
    () => fetchAssignmentSubmissions(assignmentId), [assignmentId], { enabled: !!assignmentId, pollMs: 4000 },
  );

  // Default to the assignment with the most work waiting.
  useEffect(() => {
    if (assignmentId || !assignments.data?.length) return;
    const busiest = [...assignments.data].sort((a, b) => b.to_review_count - a.to_review_count)[0];
    navigate(`review/${busiest.id}`);
  }, [assignmentId, assignments.data, navigate]);

  // Deep links (e.g. from the dashboard) may point into another section.
  const assignment = roster.data?.assignment;
  useEffect(() => {
    if (assignment && assignment.section_id !== sectionId) onSectionChange(assignment.section_id);
  }, [assignment, sectionId, onSectionChange]);

  const rows = useMemo(() => roster.data?.students ?? [], [roster.data]);
  const visibleRows = rows.filter((r) => {
    const f = FILTERS.find((x) => x.key === filter);
    return !f.match || f.match(reviewState(r.submission));
  });
  const submitted = rows.filter((r) => r.submission).map((r) => r.submission.id);
  const counts = Object.fromEntries(
    FILTERS.map((f) => [f.key, f.match ? rows.filter((r) => f.match(reviewState(r.submission))).length : rows.length]),
  );

  const select = (id) => navigate(`review/${assignmentId}/${id}`);
  // A different section has different assignments, so drop the current selection.
  const changeSection = (id) => { onSectionChange(id); navigate('review'); };
  const picker = <SectionPicker sections={sections} sectionId={sectionId} onSectionChange={changeSection} />;
  const nextToReview = rows.find((r) => ['ready', 'failed'].includes(reviewState(r.submission)));

  if (assignments.data?.length === 0) {
    return (
      <>
        <PageHeader eyebrow="Review & grade" title="Nothing to grade yet" actions={picker} />
        <EmptyState icon="clipboard" title="This section has no assignments">
          Create an assignment first. Submissions show up here as students turn them in.
        </EmptyState>
      </>
    );
  }

  return (
    <div className="g-review">
      <PageHeader
        eyebrow="Review & grade"
        title={(
          <label className="g-select g-select--title">
            <select
              value={assignmentId || ''}
              onChange={(e) => navigate(`review/${e.target.value}`)}
              aria-label="Assignment"
            >
              {(assignments.data || []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}{a.to_review_count ? ` (${a.to_review_count} to review)` : ''}
                </option>
              ))}
            </select>
            <Icon name="chevronDown" size={18} />
          </label>
        )}
        subtitle={assignment && `${assignment.section_code} · ${formatScore(assignment.max_score)} pts · ${dueInfo(assignment.due_date).label}`}
        actions={picker}
      />
      <Alert>{roster.error?.message || assignments.error?.message}</Alert>

      <div className="g-review-body">
        <aside className="g-queue">
          <div className="g-queue-filters">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                className={filter === f.key ? 'is-active' : ''}
                onClick={() => setFilter(f.key)}
              >
                {f.label}<span>{counts[f.key]}</span>
              </button>
            ))}
          </div>
          {roster.loading && !roster.data ? <Loading /> : (
            <ul className="g-queue-list">
              {visibleRows.map((row) => (
                <QueueRow
                  key={row.student.id}
                  row={row}
                  active={row.submission?.id === submissionId}
                  onSelect={select}
                />
              ))}
              {visibleRows.length === 0 && <li className="g-muted g-queue-empty">No students in this view.</li>}
            </ul>
          )}
        </aside>

        <section className="g-review-detail">
          {submissionId ? (
            <GradeSubmission
              key={submissionId}
              submissionId={submissionId}
              queue={submitted}
              onSelect={select}
              onChanged={() => { roster.refresh(); onGraded?.(); }}
            />
          ) : (
            <EmptyState icon="inbox" title={submitted.length ? 'Pick a student to start grading' : 'No submissions yet'}>
              {submitted.length
                ? 'Each submission arrives with an AI assessment: a suggested score, a question-by-question breakdown and a draft comment.'
                : 'This list updates on its own. Submissions appear here the moment students turn them in.'}
              {nextToReview && (
                <button type="button" className="g-link g-empty-link" onClick={() => select(nextToReview.submission.id)}>
                  Start with {nextToReview.student.full_name} <Icon name="arrowRight" size={13} />
                </button>
              )}
            </EmptyState>
          )}
        </section>
      </div>
    </div>
  );
}
