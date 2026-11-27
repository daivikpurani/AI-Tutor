import React, { useRef, useState } from 'react';
import Icon from './Icon';

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Drag-and-drop or click-to-browse picker for a single PDF. */
export default function FileDrop({ file, onFile, disabled, prompt = 'Drop a PDF here or click to browse', compact }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState(null);

  function accept(f) {
    if (!f) return;
    if (!f.name.toLowerCase().endsWith('.pdf')) {
      setError('Only PDF files are supported.');
      return;
    }
    setError(null);
    onFile(f);
  }

  if (file) {
    return (
      <div className={`g-file ${compact ? 'g-file--compact' : ''}`}>
        <div className="g-file-icon"><Icon name="file" size={18} /></div>
        <div className="g-file-meta">
          <div className="g-file-name">{file.name}</div>
          <div className="g-file-size">{formatSize(file.size)}</div>
        </div>
        {!disabled && (
          <button type="button" className="g-icon-btn" onClick={() => onFile(null)} aria-label="Remove file">
            <Icon name="x" size={15} />
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        className={`g-drop ${dragging ? 'is-dragging' : ''} ${compact ? 'g-drop--compact' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); accept(e.dataTransfer.files?.[0]); }}
        disabled={disabled}
      >
        <span className="g-drop-icon"><Icon name="upload" size={20} /></span>
        <span className="g-drop-text">{prompt}</span>
        <span className="g-drop-hint">PDF only</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(e) => { accept(e.target.files?.[0]); e.target.value = ''; }}
      />
      {error && <div className="g-field-error">{error}</div>}
    </>
  );
}
