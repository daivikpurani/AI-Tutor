import React, { useEffect, useState } from 'react';
import { createAssignment, extractQuestionsFromPdf } from '../api';
import FileDrop from '../shared/FileDrop';
import Icon from '../shared/Icon';
import { useToast } from '../shared/Toast';
import { Alert, Button, Card, Field, PageHeader, Spinner, Toggle } from '../shared/ui';
import SectionPicker from './SectionPicker';

/** Two weeks out at 23:59 local, formatted for <input type="datetime-local">. */
function defaultDueDate() {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  d.setHours(23, 59, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const INITIAL = {
  title: '',
  description: '',
  dueDate: defaultDueDate(),
  maxScore: 100,
  lateAllowed: false,
  instructions: '',
  questions: '',
};

export default function CreateAssignment({ sections, sectionId, onSectionChange, navigate, onCreated }) {
  const notify = useToast();
  const [form, setForm] = useState(INITIAL);
  const [pdf, setPdf] = useState(null);
  const [pdfPreview, setPdfPreview] = useState(null);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  useEffect(() => {
    if (!pdf) { setPdfPreview(null); return undefined; }
    const url = URL.createObjectURL(pdf);
    setPdfPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [pdf]);

  async function handlePdf(file) {
    setPdf(file);
    if (!file) return;
    setExtracting(true);
    setError(null);
    try {
      const { text } = await extractQuestionsFromPdf(file);
      setForm((f) => ({ ...f, questions: text || '' }));
    } catch (err) {
      setError(`Couldn't read text from that PDF: ${err.message}`);
    } finally {
      setExtracting(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.questions.trim() && !pdf) {
      setError('Add the homework questions: upload a PDF or paste the text.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await createAssignment({
        section_id: sectionId,
        title: form.title.trim(),
        description: form.description.trim(),
        questions_content: form.questions.trim(),
        grading_instructions: form.instructions.trim(),
        max_score: form.maxScore,
        due_date: new Date(form.dueDate).toISOString(),
        late_submission_allowed: form.lateAllowed,
      }, pdf);
      notify(`"${form.title.trim()}" is now visible to your students`);
      onCreated?.();
      navigate('assignments');
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <PageHeader
        eyebrow={(
          <button type="button" className="g-back" onClick={() => navigate('assignments')}>
            <Icon name="chevronLeft" size={14} /> Assignments
          </button>
        )}
        title="New assignment"
        subtitle="Students see it as soon as you publish it. The AI grades against the question text below."
        actions={<SectionPicker sections={sections} sectionId={sectionId} onSectionChange={onSectionChange} />}
      />
      <Alert onDismiss={() => setError(null)}>{error}</Alert>

      <div className="g-split">
        <div className="g-stack">
          <Card title="Details" icon="clipboard">
            <div className="g-form">
              <Field label="Title">
                <input value={form.title} onChange={set('title')} placeholder="e.g. Homework 4: Greedy Algorithms" required />
              </Field>
              <Field label="Short description" optional>
                <input value={form.description} onChange={set('description')} placeholder="What this assignment covers" />
              </Field>
              <div className="g-form-row">
                <Field label="Due">
                  <input type="datetime-local" value={form.dueDate} onChange={set('dueDate')} required />
                </Field>
                <Field label="Points">
                  <input
                    type="number"
                    min={1}
                    step="any"
                    value={form.maxScore}
                    onChange={(e) => setForm((f) => ({ ...f, maxScore: Number(e.target.value) }))}
                    required
                  />
                </Field>
              </div>
              <Toggle
                checked={form.lateAllowed}
                onChange={(lateAllowed) => setForm((f) => ({ ...f, lateAllowed }))}
                label="Accept late submissions"
                hint="Late work is flagged for you when grading."
              />
            </div>
          </Card>

          <Card title="Guidance for the AI grader" icon="sparkles">
            <Field
              label="Grading instructions"
              optional
              hint="Point values stated in the questions (e.g. “Q1 (10 pts)”) are used for the per-question breakdown."
            >
              <textarea
                rows={6}
                value={form.instructions}
                onChange={set('instructions')}
                placeholder={'e.g. Full credit requires a correct recurrence AND a runtime analysis.\nAward partial credit for a correct approach with arithmetic slips.\nDo not penalise pseudocode syntax.'}
              />
            </Field>
          </Card>
        </div>

        <Card title="Questions" icon="file" className="g-questions-card">
          <FileDrop file={pdf} onFile={handlePdf} prompt="Drop the homework PDF here or click to browse" />
          {pdfPreview && (
            <iframe title="Questions PDF preview" src={pdfPreview} className="g-pdf-frame g-pdf-frame--preview" />
          )}
          <Field
            label={pdf ? 'Extracted question text' : 'Or paste the questions'}
            hint={pdf ? 'Students see the PDF. The AI grades against this text, so fix any extraction errors here.' : undefined}
          >
            {extracting ? (
              <div className="g-extracting"><Spinner /> Reading the PDF…</div>
            ) : (
              <textarea
                rows={pdf ? 8 : 14}
                value={form.questions}
                onChange={set('questions')}
                placeholder={'Q1 (10 pts). …\n\nQ2 (15 pts). …'}
              />
            )}
          </Field>
        </Card>
      </div>

      <div className="g-form-footer">
        <Button variant="ghost" onClick={() => navigate('assignments')}>Cancel</Button>
        <Button type="submit" icon="send" loading={saving} disabled={extracting || !sectionId}>Publish assignment</Button>
      </div>
    </form>
  );
}
