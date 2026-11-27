import React, { useEffect, useRef, useState } from 'react';
import { fetchSubmission, releaseGrade, rerunAssessment, submissionFileUrl } from '../api';
import AssessmentReport from '../shared/AssessmentReport';
import { useLoader } from '../shared/hooks';
import { formatDateTime, formatScore, relativeTime } from '../shared/format';
import Icon from '../shared/Icon';
import PdfViewer from '../shared/PdfViewer';
import { useToast } from '../shared/Toast';
import { Alert, Avatar, Button, Card, Field, Loading, Pill, Toggle } from '../shared/ui';

const ASSESSING = ['queued', 'running'];

function AssessingCard() {
  return (
    <div className="g-assessing">
      <div className="g-assessing-orb"><Icon name="sparkles" size={20} /></div>
      <div>
        <strong>The AI is assessing this submission</strong>
        <p>It reads every answer, checks it against the questions and your course materials, and
          drafts feedback. This usually takes 10–30 seconds and updates on its own.</p>
      </div>
      <div className="g-shimmer" aria-hidden="true"><span /><span /><span /></div>
    </div>
  );
}

function GradeForm({ submission, draft, onReleased }) {
  const notify = useToast();
  const grade = submission.grade;
  const ai = submission.ai?.assessment;
  const max = submission.max_score;

  const [score, setScore] = useState(grade ? String(grade.score) : '');
  const [feedback, setFeedback] = useState(grade?.professor_feedback ?? '');
  const [share, setShare] = useState(grade?.share_ai_feedback ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  // "Use as my feedback" in the AI report replaces the text but keeps the score.
  useEffect(() => { if (draft) setFeedback(draft.text); }, [draft]);

  const numericScore = Number(score);
  const valid = score !== '' && numericScore >= 0 && numericScore <= max;

  async function handleRelease(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await releaseGrade({ submissionId: submission.id, score: numericScore, feedback, shareAiFeedback: share });
      notify(`${grade?.is_released ? 'Updated grade' : 'Grade released'} for ${submission.student.first_name}`);
      onReleased();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title={grade?.is_released ? 'Released grade' : 'Final grade'} icon="award" className="g-grade-card">
      {grade?.is_released && (
        <div className="g-released-banner">
          <Icon name="checkCircle" size={14} />
          Released{grade.released_at && ` ${relativeTime(grade.released_at)}`}. {submission.student.first_name} can see it.
        </div>
      )}
      <form className="g-form" onSubmit={handleRelease}>
        <div className="g-score-input">
          <input
            type="number"
            min={0}
            max={max}
            step={0.5}
            value={score}
            onChange={(e) => setScore(e.target.value)}
            placeholder="—"
            aria-label="Final score"
            required
          />
          <span>/ {formatScore(max)}</span>
          {ai && String(ai.score) !== score && (
            <button type="button" className="g-suggest" onClick={() => setScore(String(ai.score))}>
              <Icon name="sparkles" size={12} /> Use AI score {formatScore(ai.score)}
            </button>
          )}
        </div>

        <Field label="Feedback to the student">
          <textarea
            rows={5}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="What they did well, and the one thing to focus on next…"
          />
        </Field>
        {ai?.professor?.suggested_feedback && !feedback && (
          <button type="button" className="g-link" onClick={() => setFeedback(ai.professor.suggested_feedback)}>
            <Icon name="sparkles" size={12} /> Start from the AI's draft
          </button>
        )}

        <Toggle
          checked={share}
          onChange={setShare}
          label="Share the AI's question-by-question feedback"
          hint="Instructor-only notes are never shared. If your score differs from the AI's, its points are hidden."
        />
        <Alert onDismiss={() => setError(null)}>{error}</Alert>
        <Button type="submit" icon="send" loading={saving} disabled={!valid} className="g-btn--block">
          {grade?.is_released ? 'Update released grade' : `Release to ${submission.student.first_name}`}
        </Button>
      </form>
    </Card>
  );
}

function AiPanel({ submission, onRerun, rerunning, onUseFeedback }) {
  const { ai, practice_feedback: practice } = submission;

  return (
    <div className="g-stack">
      {practice && (
        <div className="g-practice-note">
          <Icon name="target" size={14} />
          <span>
            Before submitting, {submission.student.first_name} ran an AI practice check
            {practice.score !== undefined && <> (estimated <strong>{formatScore(practice.score)}/{formatScore(practice.max_score)}</strong>)</>}
            .
          </span>
        </div>
      )}

      {ASSESSING.includes(ai.status) && <AssessingCard />}

      {ai.status === 'failed' && (
        <Card title="AI assessment failed" icon="alert">
          <p className="g-muted">{ai.error}</p>
          <Button variant="secondary" icon="refresh" loading={rerunning} onClick={onRerun}>Try again</Button>
        </Card>
      )}

      {!ai.status && (
        <Card title="No AI assessment yet" icon="sparkles">
          <p className="g-muted">This submission was made before automatic assessment was enabled.</p>
          <Button variant="secondary" icon="sparkles" loading={rerunning} onClick={onRerun}>Run AI assessment</Button>
        </Card>
      )}

      {ai.status === 'complete' && ai.assessment && (
        <>
          <AssessmentReport assessment={ai.assessment} audience="professor" onUseFeedback={onUseFeedback} />
          <div className="g-report-actions">
            <span>Assessed {formatDateTime(ai.assessed_at)}</span>
            <button type="button" className="g-link" onClick={onRerun} disabled={rerunning}>
              <Icon name="refresh" size={12} /> Re-run assessment
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default function GradeSubmission({ submissionId, queue, onSelect, onChanged }) {
  const [assessing, setAssessing] = useState(false);
  const wasAssessing = useRef(false);
  const [rerunning, setRerunning] = useState(false);
  const [draft, setDraft] = useState(null);
  // Poll only while the AI is working.
  const { data: submission, error, refresh } = useLoader(
    () => fetchSubmission(submissionId).then((s) => {
      const nowAssessing = ASSESSING.includes(s.ai.status);
      if (wasAssessing.current && !nowAssessing) onChanged(); // AI just finished: refresh the queue
      wasAssessing.current = nowAssessing;
      setAssessing(nowAssessing);
      return s;
    }),
    [submissionId],
    { pollMs: assessing ? 2500 : 0 },
  );

  if (error) return <Alert>{error.message}</Alert>;
  if (!submission) return <Loading label="Loading submission…" />;

  const index = queue.indexOf(submissionId);
  const prev = index > 0 ? queue[index - 1] : null;
  const next = index >= 0 && index < queue.length - 1 ? queue[index + 1] : null;

  async function handleRerun() {
    setRerunning(true);
    try {
      await rerunAssessment(submissionId);
      await refresh();
      onChanged();
    } finally {
      setRerunning(false);
    }
  }


  return (
    <div className="g-grader">
      <header className="g-grader-head">
        <Avatar name={submission.student.full_name} size={40} />
        <div className="g-grader-who">
          <strong>{submission.student.full_name}</strong>
          <span>
            Submitted {formatDateTime(submission.submission_date)}
            {submission.attempt_number > 1 && ` · attempt ${submission.attempt_number}`}
          </span>
        </div>
        {submission.is_late && <Pill tone="low" icon="clock">Late</Pill>}
        <div className="g-grader-nav">
          <button type="button" className="g-icon-btn" disabled={!prev} onClick={() => onSelect(prev)} title="Previous student">
            <Icon name="chevronLeft" size={16} />
          </button>
          <span>{index + 1} of {queue.length}</span>
          <button type="button" className="g-icon-btn" disabled={!next} onClick={() => onSelect(next)} title="Next student">
            <Icon name="chevronRight" size={16} />
          </button>
        </div>
      </header>

      <div className="g-grader-body">
        <div className="g-grader-doc">
          {submission.has_file ? (
            <PdfViewer src={submissionFileUrl(submission.id)} title={`Submission by ${submission.student.full_name}`} fileName={submission.file_name} />
          ) : submission.submission_text ? (
            <pre className="g-plain-submission">{submission.submission_text}</pre>
          ) : (
            <Alert>The submitted file is missing on the server.</Alert>
          )}
        </div>
        <div className="g-grader-side">
          <GradeForm
            submission={submission}
            draft={draft}
            onReleased={() => { refresh(); onChanged(); }}
          />
          <AiPanel
            submission={submission}
            onRerun={handleRerun}
            rerunning={rerunning}
            onUseFeedback={(text) => setDraft({ text })}
          />
        </div>
      </div>
    </div>
  );
}
