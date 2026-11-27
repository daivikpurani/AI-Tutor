import React, { useState } from 'react';
import Icon from './Icon';
import { Pill, ScoreRing } from './ui';
import { formatScore } from './format';

const STATUS = {
  correct: { label: 'Correct', tone: 'good', icon: 'checkCircle' },
  partial: { label: 'Partial credit', tone: 'ok', icon: 'target' },
  incorrect: { label: 'Incorrect', tone: 'low', icon: 'x' },
  missing: { label: 'Not answered', tone: 'muted', icon: 'alert' },
};

const CONFIDENCE = {
  high: { label: 'High confidence', tone: 'good' },
  medium: { label: 'Medium confidence', tone: 'ok' },
  low: { label: 'Low confidence', tone: 'low' },
};

function sourceLabel(source) {
  return source.page ? `${source.title} · p.${source.page}` : source.title;
}

function QuestionRow({ question, audience, showScores }) {
  const status = STATUS[question.status] || STATUS.partial;
  // Open the ones that need attention; correct answers stay collapsed.
  const [open, setOpen] = useState(question.status !== 'correct');
  const pct = showScores && question.max_score ? (question.score / question.max_score) * 100 : null;
  const yours = audience === 'student';

  return (
    <li className={`g-q g-q--${status.tone} ${open ? 'is-open' : ''}`}>
      <button type="button" className="g-q-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="g-q-label">{question.label}</span>
        <span className="g-q-title">{question.title || 'Question'}</span>
        <Pill tone={status.tone} icon={status.icon}>{status.label}</Pill>
        {showScores && (
          <span className="g-q-points">
            <span className="g-q-bar"><span style={{ width: `${pct}%` }} /></span>
            {formatScore(question.score)}/{formatScore(question.max_score)}
          </span>
        )}
        <Icon name="chevronDown" size={15} className="g-q-chevron" />
      </button>
      {open && (
        <div className="g-q-body">
          {question.feedback && <p>{question.feedback}</p>}
          {question.evidence && (
            <blockquote className="g-evidence">
              <span>{yours ? 'From your answer' : 'From the submission'}</span>
              {question.evidence}
            </blockquote>
          )}
          {question.fix && (
            <div className="g-fix">
              <Icon name="lightbulb" size={14} />
              <div>
                <strong>{yours ? 'To earn full credit' : 'What would earn full credit'}</strong>
                {question.fix}
              </div>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function ProfessorNotes({ notes, onUseFeedback }) {
  if (!notes) return null;
  const { rationale, flags, suggested_feedback: draft } = notes;
  if (!rationale && !flags?.length && !draft) return null;
  return (
    <section className="g-report-private">
      <div className="g-report-private-head">
        <Icon name="lock" size={13} /> Instructor only — never shown to the student
      </div>
      {rationale && (
        <div className="g-report-block">
          <h4>How the AI reached this score</h4>
          <p>{rationale}</p>
        </div>
      )}
      {flags?.length > 0 && (
        <div className="g-report-block">
          <h4>Worth a second look</h4>
          <ul className="g-flags">
            {flags.map((f) => (
              <li key={f}><Icon name="flag" size={13} />{f}</li>
            ))}
          </ul>
        </div>
      )}
      {draft && (
        <div className="g-report-block">
          <div className="g-report-block-head">
            <h4>Suggested message to the student</h4>
            {onUseFeedback && (
              <button type="button" className="g-link" onClick={() => onUseFeedback(draft)}>
                Use as my feedback <Icon name="arrowRight" size={12} />
              </button>
            )}
          </div>
          <p className="g-draft">{draft}</p>
        </div>
      )}
    </section>
  );
}

/**
 * Structured AI assessment.
 * audience: 'student' (second person, no instructor notes) | 'professor'
 */
export default function AssessmentReport({ assessment, audience, onUseFeedback, heading, hideScore = false }) {
  const [showSources, setShowSources] = useState(false);
  if (!assessment) return null;

  const showScores = assessment.score !== undefined;
  const confidence = CONFIDENCE[assessment.confidence];
  const isPractice = assessment.mode === 'practice';
  const questions = assessment.questions || [];

  return (
    <article className="g-report">
      <header className="g-report-head">
        {showScores && !hideScore && (
          <ScoreRing
            score={assessment.score}
            maxScore={assessment.max_score}
            percentage={assessment.percentage}
            letter={assessment.letter_grade}
            size={92}
          />
        )}
        <div className="g-report-summary">
          <div className="g-report-kicker">
            <Icon name="sparkles" size={13} />
            {heading || (isPractice ? 'AI practice check' : 'AI assessment')}
            {audience === 'professor' && confidence && (
              <Pill tone={confidence.tone} title={assessment.confidence_reason}>{confidence.label}</Pill>
            )}
          </div>
          {assessment.summary && <p>{assessment.summary}</p>}
          {audience === 'professor' && assessment.confidence_reason && (
            <p className="g-report-reason">{assessment.confidence_reason}</p>
          )}
          {audience === 'student' && isPractice && showScores && (
            <p className="g-report-note">
              <Icon name="alert" size={12} /> Estimated score only. Your professor sets the final grade.
            </p>
          )}
        </div>
      </header>

      {questions.length > 0 && (
        <section className="g-report-section">
          <h3>Question by question</h3>
          <ul className="g-q-list">
            {questions.map((q) => (
              <QuestionRow key={q.label} question={q} audience={audience} showScores={showScores} />
            ))}
          </ul>
        </section>
      )}

      {(assessment.strengths?.length > 0 || assessment.improvements?.length > 0) && (
        <section className="g-report-grid">
          {assessment.strengths?.length > 0 && (
            <div className="g-report-col g-report-col--good">
              <h3><Icon name="check" size={14} /> What {audience === 'student' ? 'you' : 'they'} did well</h3>
              <ul>
                {assessment.strengths.map((s) => <li key={s}>{s}</li>)}
              </ul>
            </div>
          )}
          {assessment.improvements?.length > 0 && (
            <div className="g-report-col g-report-col--fix">
              <h3><Icon name="target" size={14} /> What to improve</h3>
              <ul>
                {assessment.improvements.map((item) => (
                  <li key={item.issue}>
                    <span>{item.issue}</span>
                    {item.how_to_fix && <span className="g-howto">{item.how_to_fix}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {assessment.misconceptions?.length > 0 && (
        <section className="g-report-section">
          <h3>Concepts to revisit</h3>
          <ul className="g-chips">
            {assessment.misconceptions.map((m) => <li key={m}>{m}</li>)}
          </ul>
        </section>
      )}

      {assessment.next_steps?.length > 0 && (
        <section className="g-report-section">
          <h3>{audience === 'student' ? 'Your next steps' : 'Recommended next steps'}</h3>
          <ol className="g-steps">
            {assessment.next_steps.map((step) => (
              <li key={step.action}>
                <span>{step.action}</span>
                {step.source && (
                  <span className="g-source-chip"><Icon name="book" size={12} />{sourceLabel(step.source)}</span>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      {audience === 'professor' && <ProfessorNotes notes={assessment.professor} onUseFeedback={onUseFeedback} />}

      <footer className="g-report-foot">
        {assessment.sources?.length > 0 ? (
          <button type="button" className="g-link" onClick={() => setShowSources(!showSources)}>
            <Icon name="book" size={12} />
            {showSources ? 'Hide' : 'Show'} the {assessment.sources.length} course-material excerpts the AI used
          </button>
        ) : (
          <span>No course materials were available. Assessed against the assignment only.</span>
        )}
      </footer>
      {showSources && (
        <ul className="g-sources">
          {assessment.sources.map((s) => (
            <li key={s.id}>
              <div className="g-source-title"><span>{s.id}</span>{sourceLabel(s)}</div>
              <p>{s.excerpt}</p>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
