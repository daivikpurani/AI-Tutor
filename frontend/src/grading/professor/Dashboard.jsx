import React from 'react';
import { useAuth } from '../auth/AuthContext';
import { fetchProfessorOverview } from '../api';
import { useLoader } from '../shared/hooks';
import { formatScore, greeting, relativeTime } from '../shared/format';
import Icon from '../shared/Icon';
import { Alert, Avatar, Button, Card, EmptyState, Loading, PageHeader, Pill, StatTile } from '../shared/ui';
import ReviewStatus from './ReviewStatus';

function SectionCard({ section, onOpen }) {
  return (
    <article className="g-course">
      <div className="g-course-top">
        <span className="g-course-code">{section.section_code}</span>
        <Pill tone="neutral">{section.semester} {section.year}</Pill>
      </div>
      <h3>{section.course_name}</h3>
      <div className="g-course-meta">
        <span><Icon name="calendar" size={13} />{section.schedule}</span>
        {section.location && <span><Icon name="mapPin" size={13} />{section.location}</span>}
      </div>
      <dl className="g-course-stats">
        <div><dt>Students</dt><dd>{section.enrolled_count}</dd></div>
        <div><dt>Assignments</dt><dd>{section.assignment_count}</dd></div>
        <div><dt>Materials</dt><dd>{section.material_count}</dd></div>
      </dl>
      <div className="g-course-actions">
        <Button
          variant={section.to_review_count ? 'primary' : 'secondary'}
          icon="inbox"
          onClick={() => onOpen(section.id, 'review')}
        >
          {section.to_review_count ? `Review ${section.to_review_count}` : 'Review'}
        </Button>
        <Button variant="ghost" icon="plus" onClick={() => onOpen(section.id, 'assignments/new')}>Assignment</Button>
        <Button variant="ghost" icon="layers" onClick={() => onOpen(section.id, 'materials')}>Materials</Button>
      </div>
    </article>
  );
}

export default function Dashboard({ navigate, onSectionChange }) {
  const { user } = useAuth();
  const { data, error, loading } = useLoader(fetchProfessorOverview, [], { pollMs: 5000 });

  const open = (sectionId, path) => {
    onSectionChange(sectionId);
    navigate(path);
  };

  return (
    <>
      <PageHeader
        eyebrow={greeting()}
        title={`Prof. ${user.last_name}`}
        subtitle="Here's where your classes stand. This page refreshes on its own as students submit."
      />
      <Alert>{error?.message}</Alert>
      {loading && !data && <Loading />}

      {data && data.sections.length === 0 && (
        <EmptyState icon="users" title="No course sections assigned yet">
          A moderator assigns course sections to instructors. Once you're assigned one, it will appear here.
        </EmptyState>
      )}

      {data && data.sections.length > 0 && (
        <>
          <div className="g-stats">
            <StatTile icon="users" label="Students" value={data.stats.students} />
            <StatTile icon="clipboard" label="Assignments" value={data.stats.assignments} />
            <StatTile
              icon="inbox"
              label="Awaiting review"
              value={data.stats.to_review}
              tone={data.stats.to_review ? 'accent' : 'neutral'}
            />
            <StatTile icon="checkCircle" label="Grades released" value={data.stats.released} tone="good" />
          </div>

          <h2 className="g-section-title">Your courses</h2>
          <div className="g-course-grid">
            {data.sections.map((s) => <SectionCard key={s.id} section={s} onOpen={open} />)}
          </div>

          <Card title="Recent submissions" icon="clock">
            {data.recent_submissions.length === 0 ? (
              <p className="g-muted">No submissions yet. They'll appear here the moment students submit.</p>
            ) : (
              <ul className="g-rows">
                {data.recent_submissions.map((s) => (
                  <li key={s.id}>
                    <button type="button" className="g-row" onClick={() => navigate(`review/${s.assignment_id}/${s.id}`)}>
                      <Avatar name={s.student.full_name} size={30} />
                      <span className="g-row-main">
                        <strong>{s.student.full_name}</strong>
                        <small>{s.assignment_title} · {relativeTime(s.submission_date)}{s.is_late ? ' · late' : ''}</small>
                      </span>
                      {s.ai_score !== null && !s.grade?.is_released && (
                        <span className="g-row-score" title="AI suggested score">
                          <Icon name="sparkles" size={12} />{formatScore(s.ai_score)}/{formatScore(s.max_score)}
                        </span>
                      )}
                      {s.grade?.is_released && (
                        <span className="g-row-score">{formatScore(s.grade.score)}/{formatScore(s.grade.max_score)}</span>
                      )}
                      <ReviewStatus submission={s} />
                      <Icon name="chevronRight" size={15} className="g-row-go" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </>
  );
}
