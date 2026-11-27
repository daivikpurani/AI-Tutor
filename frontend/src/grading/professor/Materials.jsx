import React, { useState } from 'react';
import { fetchMaterialsForSection, materialFileUrl, uploadMaterial } from '../api';
import FileDrop from '../shared/FileDrop';
import { useLoader } from '../shared/hooks';
import { formatDate } from '../shared/format';
import Icon from '../shared/Icon';
import { useToast } from '../shared/Toast';
import { Alert, Button, Card, EmptyState, Field, Loading, PageHeader, Pill } from '../shared/ui';
import SectionPicker from './SectionPicker';

function titleFromFile(name) {
  return name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
}

export default function Materials({ sections, sectionId, onSectionChange, onUploaded }) {
  const notify = useToast();
  const { data: materials, error: loadError, loading, refresh } = useLoader(
    () => fetchMaterialsForSection(sectionId), [sectionId], { enabled: !!sectionId },
  );
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);

  function pickFile(f) {
    setFile(f);
    if (f && !title) setTitle(titleFromFile(f.name));
  }

  async function handleUpload(e) {
    e.preventDefault();
    if (!file) { setError('Choose a PDF to upload.'); return; }
    setUploading(true);
    setError(null);
    try {
      const { material } = await uploadMaterial(sectionId, title.trim(), file, description.trim());
      notify(`"${material.title}" indexed: ${material.statistics?.num_chunks ?? 'all'} passages searchable by the AI`);
      setFile(null);
      setTitle('');
      setDescription('');
      refresh();
      onUploaded?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Course materials"
        title="What the AI grades against"
        subtitle="Lecture notes and readings are split into passages and indexed. The AI cites them in its feedback so students know exactly what to review."
        actions={<SectionPicker sections={sections} sectionId={sectionId} onSectionChange={onSectionChange} />}
      />

      <div className="g-split g-split--narrow-left">
        <Card title="Add material" icon="upload">
          <form className="g-form" onSubmit={handleUpload}>
            <FileDrop file={file} onFile={pickFile} disabled={uploading} />
            <Field label="Title">
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Lecture 5: Greedy Algorithms" required />
            </Field>
            <Field label="Description" optional>
              <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Topics covered" />
            </Field>
            <Alert onDismiss={() => setError(null)}>{error}</Alert>
            <Button type="submit" icon="upload" loading={uploading} className="g-btn--block">
              {uploading ? 'Uploading & indexing…' : 'Upload and index'}
            </Button>
            {uploading && <p className="g-field-hint">Indexing can take up to a minute for long documents.</p>}
          </form>
        </Card>

        <Card title={`Library${materials ? ` · ${materials.length}` : ''}`} icon="layers">
          <Alert>{loadError?.message}</Alert>
          {loading && !materials && <Loading />}
          {materials && materials.length === 0 && (
            <EmptyState icon="layers" title="No materials yet">
              Without materials the AI grades from the questions alone and can't point students to readings.
            </EmptyState>
          )}
          {materials && materials.length > 0 && (
            <ul className="g-materials">
              {materials.map((m) => (
                <li key={m.id}>
                  <span className="g-material-icon"><Icon name="file" size={16} /></span>
                  <span className="g-material-main">
                    <strong>{m.title}</strong>
                    <small>{m.description || m.file_name} · {formatDate(m.created_at)}</small>
                  </span>
                  {m.is_indexed
                    ? <Pill tone="good" icon="check">{m.chunk_count} passages</Pill>
                    : <Pill tone="ok">Not indexed</Pill>}
                  <a className="g-icon-btn" href={materialFileUrl(m.id)} target="_blank" rel="noopener noreferrer" title="Open PDF">
                    <Icon name="external" size={15} />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
