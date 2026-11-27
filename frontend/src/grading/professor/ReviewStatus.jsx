import React from 'react';
import { Pill } from '../shared/ui';

/** Where a submission sits in the professor's grading workflow. */
export function reviewState(submission) {
  if (!submission) return 'missing';
  if (submission.grade?.is_released) return 'released';
  if (submission.ai_status === 'queued' || submission.ai_status === 'running') return 'assessing';
  if (submission.ai_status === 'failed') return 'failed';
  return 'ready';
}

const STATES = {
  missing: { label: 'Not submitted', tone: 'muted' },
  assessing: { label: 'AI assessing', tone: 'ai', icon: 'sparkles' },
  failed: { label: 'AI failed', tone: 'low', icon: 'alert' },
  ready: { label: 'Ready to review', tone: 'accent', icon: 'inbox' },
  released: { label: 'Released', tone: 'good', icon: 'check' },
};

export default function ReviewStatus({ submission }) {
  const state = STATES[reviewState(submission)];
  return <Pill tone={state.tone} icon={state.icon}>{state.label}</Pill>;
}
