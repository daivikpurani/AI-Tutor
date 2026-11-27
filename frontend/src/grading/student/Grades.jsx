import React from 'react';
import { fetchMySubmissions } from '../api';
import { useLoader } from '../shared/hooks';
import { formatDateTime, formatScore, scoreTone } from '../shared/format';
import Icon from '../shared/Icon';
import { Alert, Card, EmptyState, Loading, PageHeader, Pill, ScoreRing, StatTile } from '../shared/ui';

/** Keep only the newest attempt per assignment (the list arrives newest-first). */
function latestPerAssignment(submissions) {
  const seen = new Set();
  return submissions.filter((s) => !seen.has(s.assignment_id) && seen.add(s.assignment_id));
}

export default function Grades({ navigate }) {
  const { data, error, loading } = useLoader(fetchMySubmissions, [], { pollMs: 6000 });
  const items = data ? latestPerAssignment(data) : [];
  const graded = items.filter((s) => s.grade);
  const average = graded.length
    ? Math.round(graded.reduce((sum, s) => sum + s.grade.percentage, 0) / graded.length)
    : null;

  return (
    <>
      <PageHeader eyebrow="Grades" title="Your results" subtitle="Grades appear here once your professor releases them." />
      <Alert>{error?.message}</Alert>
      {loading && !data && <Loading />}

      {data && items.length === 0 && (
        <EmptyState icon="award" title="Nothing submitted yet">
          Submit an assignment and your grade will show up here once it's released.
        </EmptyState>
      )}

      {items.length > 0 && (
        <>
          <div className="g-stats">
            <StatTile icon="trendingUp" label="Average" value={average === null ? '—' : `${average}%`} tone={scoreTone(average) === 'good' ? 'good' : 'neutral'} />
            <StatTile icon="checkCircle" label="Graded" value={graded.length} tone="good" />
            <StatTile icon="clock" label="Awaiting grade" value={items.length - graded.length} />
          </div>

          <Card>
            <ul className="g-rows">
              {items.map((s) => (
                <li key={s.id}>
                  <button type="button" className="g-row" onClick={() => navigate(`assignment/${s.assignment_id}`)}>
                    {s.grade ? (
                      <ScoreRing score={s.grade.score} percentage={s.grade.percentage} size={44} />
                    ) : (
                      <span className="g-row-pending"><Icon name="clock" size={16} /></span>
                    )}
                    <span className="g-row-main">
                      <strong>{s.assignment_title}</strong>
                      <small>{s.section_code} · submitted {formatDateTime(s.submission_date)}</small>
                    </span>
                    {s.grade ? (
                      <span className="g-row-grade">
                        {formatScore(s.grade.score)}/{formatScore(s.grade.max_score)}
                        <em>{s.grade.letter_grade}</em>
                      </span>
                    ) : (
                      <Pill tone="accent" icon="send">Awaiting review</Pill>
                    )}
                    <Icon name="chevronRight" size={15} className="g-row-go" />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </>
  );
}
