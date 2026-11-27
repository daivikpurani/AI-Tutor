import React, { useState } from 'react';
import {
  assignmentQuestionsPdfUrl,
  fetchMyAssignment,
  runPracticeCheck,
  submissionFileUrl,
  submitAssignment,
} from '../api';
import AssessmentReport from '../shared/AssessmentReport';
import FileDrop from '../shared/FileDrop';
import { useLoader } from '../shared/hooks';
import { dueInfo, formatDateTime, formatScore, relativeTime } from '../shared/format';
import Icon from '../shared/Icon';
import PdfViewer from '../shared/PdfViewer';
import { useToast } from '../shared/Toast';
import { Alert, Button, Card, Loading, PageHeader, Pill, ScoreRing } from '../shared/ui';
import { PROGRESS, isClosed } from './progress';

function Questions({ assignment }) {
  if (assignment.has_questions_pdf) {
    return <PdfViewer src={assignmentQuestionsPdfUrl(assignment.id)} title="Homework questions" fileName={`${assignment.title}.pdf`} />;
  }
  if (assignment.questions_content) {
    return <div className="g-questions-text">{assignment.questions_content}</div>;
  }
  return <p className="g-muted">Your professor hasn't attached the questions yet.</p>;
}

function GradeResult({ submission }) {
  const { grade } = submission;
  return (
    <Card className="g-result">
      <div className="g-result-head">
        <ScoreRing score={grade.score} maxScore={grade.max_score} percentage={grade.percentage} letter={grade.letter_grade} size={104} />
        <div>
          <div className="g-eyebrow">Final grade</div>
          <h2 className="g-result-score">{formatScore(grade.score)} / {formatScore(grade.max_score)}</h2>
          <p className="g-muted">Released by your professor{grade.released_at && ` ${relativeTime(grade.released_at)}`}</p>
        </div>
      </div>
      {grade.professor_feedback && (
        <blockquote className="g-prof-feedback">
          <Icon name="quote" size={16} />
          <p>{grade.professor_feedback}</p>
        </blockquote>
      )}
    </Card>
  );
}

function SubmittedCard({ submission, onResubmit, canResubmit }) {
  return (
    <Card className="g-submitted">
      <div className="g-submitted-head">
        <span className="g-submitted-icon"><Icon name="checkCircle" size={20} /></span>
        <div>
          <strong>Submitted. Your professor will review it.</strong>
          <p className="g-muted">
            {formatDateTime(submission.submission_date)}
            {submission.attempt_number > 1 && ` · attempt ${submission.attempt_number}`}
            {submission.is_late && ' · late'}
            {' · '}You'll see your grade here as soon as it's released.
          </p>
        </div>
      </div>
      <div className="g-btn-row">
        <a className="g-btn g-btn--secondary" href={submissionFileUrl(submission.id)} target="_blank" rel="noopener noreferrer">
          <Icon name="file" size={15} /> View what I submitted
        </a>
        {canResubmit && <Button variant="ghost" icon="upload" onClick={onResubmit}>Submit a new version</Button>}
      </div>
    </Card>
  );
}

function Workbench({ assignment, practice, onPracticed, onSubmitted }) {
  const notify = useToast();
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(null); // 'check' | 'submit'
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState(null);

  async function run(kind, action) {
    setBusy(kind);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  const check = () => run('check', async () => {
    await runPracticeCheck(assignment.id, file);
    onPracticed();
  });

  const submit = () => run('submit', async () => {
    await submitAssignment(assignment.id, file);
    setConfirming(false);
    notify('Submitted! Your professor has been notified.');
    onSubmitted();
  });

  return (
    <div className="g-stack">
      <Card title="Your solution" icon="upload">
        <FileDrop file={file} onFile={(f) => { setFile(f); setConfirming(false); }} disabled={!!busy} prompt="Drop your solution PDF here or click to browse" />
        <p className="g-field-hint g-workbench-hint">
          <Icon name="sparkles" size={12} />
          <strong>Check with AI</strong> gives you feedback without submitting. Use it as often as you like.
          Only what you <strong>submit</strong> is graded.
        </p>
        <Alert onDismiss={() => setError(null)}>{error}</Alert>
        {confirming ? (
          <div className="g-confirm">
            <span>Submit <strong>{file?.name}</strong> as your final answer?</span>
            <div className="g-btn-row">
              <Button variant="ghost" onClick={() => setConfirming(false)} disabled={busy === 'submit'}>Cancel</Button>
              <Button icon="send" loading={busy === 'submit'} onClick={submit}>Yes, submit</Button>
            </div>
          </div>
        ) : (
          <div className="g-btn-row">
            <Button variant="secondary" icon="sparkles" loading={busy === 'check'} disabled={!file || !!busy} onClick={check}>
              Check with AI
            </Button>
            <Button icon="send" disabled={!file || !!busy} onClick={() => setConfirming(true)}>Submit for grading</Button>
          </div>
        )}
      </Card>

      {busy === 'check' && (
        <div className="g-assessing">
          <div className="g-assessing-orb"><Icon name="sparkles" size={20} /></div>
          <div>
            <strong>Reading your answers…</strong>
            <p>The AI compares each answer with the questions and your course materials. About 10 seconds.</p>
          </div>
          <div className="g-shimmer" aria-hidden="true"><span /><span /><span /></div>
        </div>
      )}

      {practice && busy !== 'check' && (
        <AssessmentReport assessment={practice} audience="student" heading={`Practice check · ${relativeTime(practice.generated_at)}`} />
      )}
    </div>
  );
}

export default function AssignmentDetail({ assignmentId, navigate }) {
  const [resubmitting, setResubmitting] = useState(false);
  const { data, error, loading, refresh } = useLoader(
    () => fetchMyAssignment(assignmentId), [assignmentId], { pollMs: 6000 },
  );

  if (error) return <Alert>{error.message}</Alert>;
  if (loading && !data) return <Loading />;

  const { assignment, progress, practice_feedback: practice, submissions } = data;
  const latest = submissions[0];
  const closed = isClosed(assignment, progress);
  const status = PROGRESS[closed ? 'closed' : progress.status];
  const due = dueInfo(assignment.due_date);
  const canSubmit = !assignment.is_overdue || assignment.late_submission_allowed;
  const showWorkbench = !closed && (!latest || (resubmitting && progress.status !== 'graded'));

  return (
    <>
      <PageHeader
        eyebrow={(
          <button type="button" className="g-back" onClick={() => navigate('')}>
            <Icon name="chevronLeft" size={14} /> My assignments
          </button>
        )}
        title={assignment.title}
        subtitle={(
          <span className="g-inline-meta">
            <span>{assignment.section_code}</span>
            <span className={`g-due g-due--${due.tone}`}><Icon name="calendar" size={13} />{due.label}</span>
            <span>{formatScore(assignment.max_score)} pts</span>
          </span>
        )}
        actions={<Pill tone={status.tone} icon={status.icon}>{status.label}</Pill>}
      />
      {assignment.description && <p className="g-lede">{assignment.description}</p>}

      <div className="g-split g-split--doc">
        <Card title="Questions" icon="file" className="g-doc-card">
          <Questions assignment={assignment} />
        </Card>

        <div className="g-stack">
          {closed && (
            <Alert>This assignment closed {relativeTime(assignment.due_date)} and no longer accepts submissions.</Alert>
          )}

          {latest?.grade && (
            <>
              <GradeResult submission={latest} />
              {latest.ai_feedback && (
                <AssessmentReport
                  assessment={latest.ai_feedback}
                  audience="student"
                  heading="Detailed feedback, reviewed by your professor"
                  hideScore
                />
              )}
            </>
          )}

          {latest && !latest.grade && !resubmitting && (
            <SubmittedCard submission={latest} canResubmit={canSubmit} onResubmit={() => setResubmitting(true)} />
          )}

          {showWorkbench && (
            <Workbench
              assignment={assignment}
              practice={practice}
              onPracticed={refresh}
              onSubmitted={() => { setResubmitting(false); refresh(); }}
            />
          )}
        </div>
      </div>
    </>
  );
}
