// Turns a raw tutor answer into display-ready Markdown plus a deduped source list.
// The model cites inline as "[source: m7_dfs_20260402_121725.pdf|section]"; we lift
// those markers out of the prose and show them once as chips under the answer.

const CITATION = /\s*\[source:\s*([^\]]*)\]/gi;
// A citation still being streamed in, e.g. a trailing "[sour" or "[source: m7_d"
const PARTIAL_CITATION = /\s*\[(?:s(?:o(?:u(?:r(?:c(?:e(?::[^\]]*)?)?)?)?)?)?)?$/i;

/** "m7_dfs_20260402_121725.pdf" → "dfs" when we have no catalog title for it. */
function prettifyFilename(name) {
  return name
    .replace(/^m\d+_/, '')
    .replace(/_\d{8}_\d{6}(?=\.\w+$)/, '')
    .replace(/\.\w+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim() || name;
}

export function formatAnswer(text, sourceTitles = {}, { streaming = false } = {}) {
  const sources = [];
  const seen = new Set();
  let body = (text || '').replace(CITATION, (_, inner) => {
    for (const ref of inner.split(/[;,]/)) {
      const file = ref.split('|')[0].trim();
      if (file && !seen.has(file)) {
        seen.add(file);
        sources.push({ file, title: sourceTitles[file] || prettifyFilename(file) });
      }
    }
    return '';
  });
  if (streaming) body = body.replace(PARTIAL_CITATION, '');
  // Citations removed mid-sentence can leave " ." behind
  body = body.replace(/[ \t]+([.,;:!?])/g, '$1').trim();
  return { body, sources };
}

export const isNoAnswer = (text) => /^i don['’]t know\.?$/i.test((text || '').trim());
