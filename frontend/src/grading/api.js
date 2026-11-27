/**
 * Grading API client for the homework-grader service.
 * Vite proxies /grading → http://localhost:8001.
 *
 * The session token lives in sessionStorage, which is scoped to a single tab,
 * so a professor and a student can be signed in side by side in two tabs or
 * two browsers.
 */
const BASE = '/grading/api/v1';
const TOKEN_KEY = 'gradingSessionToken';

let unauthorizedHandler = null;

export const session = {
  get token() {
    try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  set(token) {
    try { sessionStorage.setItem(TOKEN_KEY, token); } catch { /* storage unavailable */ }
  },
  clear() {
    try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* storage unavailable */ }
  },
};

/** Called when the server rejects the session (expired / revoked). */
export function onUnauthorized(handler) {
  unauthorizedHandler = handler;
}

function errorMessage(data, fallback) {
  const { detail } = data || {};
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail.map((d) => `${d.loc?.slice(-1)[0] ?? 'field'}: ${d.msg}`).join('; ');
  }
  return fallback;
}

async function req(path, { json, form, method, ...opts } = {}) {
  const headers = { ...(opts.headers || {}) };
  if (session.token) headers.Authorization = `Bearer ${session.token}`;
  let body;
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (form) {
    body = form;
  }

  const res = await fetch(`${BASE}${path}`, {
    method: method || (body ? 'POST' : 'GET'),
    headers,
    body,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && session.token) {
    session.clear();
    unauthorizedHandler?.();
  }
  if (!res.ok) throw new Error(errorMessage(data, res.statusText || 'Request failed'));
  return data;
}

function toForm(fields) {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') form.append(key, value);
  });
  return form;
}

/** PDF embeds can't send headers, so the token rides on the query string. */
function fileUrl(path) {
  return `${BASE}${path}?access_token=${encodeURIComponent(session.token || '')}`;
}

// ── Auth ─────────────────────────────────────────────────────────────────────
export const signIn = (email, password) => req('/auth/login', { json: { email, password } });
export const signUp = (fields) => req('/auth/signup', { json: fields });
export const signOut = () => req('/auth/logout', { method: 'POST' });
export const fetchMe = () => req('/auth/me');
export const fetchDemoAccounts = () => req('/auth/demo-accounts');

// ── Professor ────────────────────────────────────────────────────────────────
export const fetchProfessorOverview = () => req('/professor/overview');
export const fetchMySections = () => req('/professor/sections').then((d) => d.sections);
export const fetchRoster = (sectionId) => req(`/professor/sections/${sectionId}/roster`);

export const fetchAssignmentsForSection = (sectionId) =>
  req(`/assignments/section/${sectionId}`).then((d) => d.assignments);

export const extractQuestionsFromPdf = (file) =>
  req('/assignments/extract-questions-pdf', { form: toForm({ file }) });

export const createAssignment = (fields, questionsPdf) =>
  req('/assignments/create-multipart', { form: toForm({ ...fields, questions_pdf: questionsPdf }) });

export const fetchMaterialsForSection = (sectionId) =>
  req(`/materials/section/${sectionId}`).then((d) => d.materials);

export const uploadMaterial = (sectionId, title, file, description) =>
  req('/materials/upload', {
    form: toForm({ section_id: sectionId, title, description, file, material_type: 'pdf' }),
  });

export const fetchAssignmentSubmissions = (assignmentId) => req(`/submissions/assignment/${assignmentId}`);
export const fetchSubmission = (submissionId) => req(`/submissions/${submissionId}`);
export const rerunAssessment = (submissionId) => req(`/grading/assess/${submissionId}`, { method: 'POST' });

export const releaseGrade = ({ submissionId, score, feedback, shareAiFeedback }) =>
  req('/grading/release', {
    json: {
      submission_id: submissionId,
      score,
      professor_feedback: feedback,
      share_ai_feedback: shareAiFeedback,
    },
  });

// ── Student ──────────────────────────────────────────────────────────────────
export const fetchMyCourses = () => req('/student/courses').then((d) => d.courses);
export const fetchMyAssignments = () => req('/student/assignments').then((d) => d.assignments);
export const fetchMyAssignment = (assignmentId) => req(`/student/assignments/${assignmentId}`);
export const fetchMySubmissions = () => req('/student/submissions').then((d) => d.submissions);

export const runPracticeCheck = (assignmentId, file) =>
  req('/grading/test', { form: toForm({ assignment_id: assignmentId, file }) }).then((d) => d.feedback);

export const submitAssignment = (assignmentId, file) =>
  req('/submissions/upload', { form: toForm({ assignment_id: assignmentId, file }) });

// ── Files ────────────────────────────────────────────────────────────────────
export const submissionFileUrl = (submissionId) => fileUrl(`/submissions/${submissionId}/file`);
export const assignmentQuestionsPdfUrl = (assignmentId) => fileUrl(`/assignments/${assignmentId}/questions-pdf`);

// Public: used by the AI-Tutor Docs page
export const fetchMaterialsCatalog = () => req('/materials/catalog').then((d) => d.materials ?? []);
export const materialFileUrl = (materialId) => `${BASE}/materials/${materialId}/file`;
