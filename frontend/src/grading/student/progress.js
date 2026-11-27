/** Student-facing labels for where they are on an assignment. */
export const PROGRESS = {
  not_started: { label: 'Not started', tone: 'neutral', icon: 'clock' },
  practiced: { label: 'Draft checked', tone: 'info', icon: 'sparkles' },
  submitted: { label: 'Submitted', tone: 'accent', icon: 'send' },
  graded: { label: 'Graded', tone: 'good', icon: 'checkCircle' },
  closed: { label: 'Closed', tone: 'muted', icon: 'lock' },
};

/** Not submitted, past due and no late work accepted. */
export function isClosed(assignment, progress) {
  return assignment.is_overdue && !assignment.late_submission_allowed && ['not_started', 'practiced'].includes(progress.status);
}

export function progressKey(assignment) {
  return isClosed(assignment, assignment.progress) ? 'closed' : assignment.progress.status;
}
