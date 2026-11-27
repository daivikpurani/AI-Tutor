import React from 'react';
import { fetchAssignmentsForSection } from '../api';
import { useLoader } from '../shared/hooks';
import { dueInfo, formatDateTime, formatScore, scoreTone } from '../shared/format';
import Icon from '../shared/Icon';
import { Alert, Button, EmptyState, Loading, PageHeader, Pill, ProgressBar } from '../shared/ui';
import SectionPicker from './SectionPicker';

function AssignmentCard({ assignment: a, onReview }) {
  const due = dueInfo(a.due_date);
  return (
    <article className="g-assignment">
      <div className="g-assignment-main">
        <div className="g-assignment-title">
          <h3>{a.title}</h3>
          {a.has_questions_pdf && <Pill tone="neutral" icon="file">PDF</Pill>}
        </div>
        {a.description && <p className="g-muted">{a.description}</p>}
        <div className="g-assignment-meta">
          <span className={`g-due g-due--${due.tone}`} title={formatDateTime(a.due_date)}>
            <Icon name="calendar" size={13} />{due.label}
          </span>
          <span><Icon name="target" size={13} />{formatScore(a.max_score)} pts</span>
          {a.late_submission_allowed && <span>Late submissions allowed</span>}
        </div>
      </div>

      <div className="g-assignment-progress">
        <div className="g-progress-label">
          <span>Submitted</span>
          <strong>{a.submitted_count}/{a.enrolled_count}</strong>
        </div>
        <ProgressBar value={a.submitted_count} max={a.enrolled_count} />
        <div className="g-assignment-figures">
          <span><strong>{a.to_review_count}</strong> to review</span>
          <span><strong>{a.released_count}</strong> released</span>
          <span className={`g-tone-${scoreTone(a.average_percentage)}`}>
            <strong>{a.average_percentage === null ? '—' : `${a.average_percentage}%`}</strong> avg
          </span>
        </div>
      </div>

      <Button variant={a.to_review_count ? 'primary' : 'secondary'} icon="inbox" onClick={() => onReview(a.id)}>
        {a.to_review_count ? 'Grade' : 'Open'}
      </Button>
    </article>
  );
}

export default function Assignments({ sections, sectionId, onSectionChange, navigate }) {
  const { data, error, loading } = useLoader(
    () => fetchAssignmentsForSection(sectionId), [sectionId], { enabled: !!sectionId, pollMs: 8000 },
  );

  return (
    <>
      <PageHeader
        eyebrow="Assignments"
        title="Homework & grading progress"
        actions={(
          <>
            <SectionPicker sections={sections} sectionId={sectionId} onSectionChange={onSectionChange} />
            <Button icon="plus" onClick={() => navigate('assignments/new')}>New assignment</Button>
          </>
        )}
      />
      <Alert>{error?.message}</Alert>
      {loading && !data && <Loading />}
      {data && data.length === 0 && (
        <EmptyState
          icon="clipboard"
          title="No assignments yet"
          action={<Button icon="plus" onClick={() => navigate('assignments/new')}>Create the first assignment</Button>}
        >
          Upload a questions PDF and the AI will grade against those exact questions.
        </EmptyState>
      )}
      {data && data.length > 0 && (
        <div className="g-stack">
          {data.map((a) => (
            <AssignmentCard key={a.id} assignment={a} onReview={(id) => navigate(`review/${id}`)} />
          ))}
        </div>
      )}
    </>
  );
}
