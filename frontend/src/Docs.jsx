import React, { useState, useEffect, useCallback } from 'react';
import './Docs.css';
import {
  fetchMaterialsCatalog,
  materialFileUrl,
} from './grading/api';

function Docs({ onNavigateToChat }) {
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [selectedId, setSelectedId] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const list = await fetchMaterialsCatalog();
      setMaterials(list);
    } catch (err) {
      setError(err.message || 'Failed to load materials');
      setMaterials([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const interval = setInterval(load, 45000);
    return () => clearInterval(interval);
  }, [load]);

  useEffect(() => {
    if (materials.length === 0) {
      setSelectedId(null);
      setPreviewUrl(null);
      return;
    }
    setSelectedId((prev) => {
      if (prev && materials.some((m) => m.id === prev)) return prev;
      return materials[0].id;
    });
  }, [materials]);

  useEffect(() => {
    if (!selectedId) {
      setPreviewUrl(null);
      return;
    }
    setPreviewUrl(materialFileUrl(selectedId));
  }, [selectedId]);

  const sections = [...new Map(
    materials.map((m) => [String(m.section_id), m.section_code || `Section ${m.section_id}`]),
  ).entries()].sort((a, b) => a[1].localeCompare(b[1]));

  const filtered = materials.filter((m) => {
    const q = searchTerm.toLowerCase();
    const matchSearch =
      !q ||
      (m.title && m.title.toLowerCase().includes(q)) ||
      (m.file_name && m.file_name.toLowerCase().includes(q)) ||
      (m.section_code && m.section_code.toLowerCase().includes(q));
    const matchSection =
      sectionFilter === 'all' || String(m.section_id) === sectionFilter;
    return matchSearch && matchSection;
  });

  const selected = materials.find((m) => m.id === selectedId);

  function openInNewTab() {
    if (previewUrl) window.open(previewUrl, '_blank', 'noopener,noreferrer');
  }

  function askAboutThis() {
    const name = selected?.title || selected?.file_name || 'this document';
    const msg = `Give me an overview of the key concepts in "${name}".`;
    if (typeof onNavigateToChat === 'function') {
      const doc = selected?.chat_document ? { name: selected.chat_document, title: name } : null;
      onNavigateToChat(msg, doc);
    } else {
      void navigator.clipboard.writeText(msg).catch(() => {});
      alert('Message copied. Open Chat and paste it into the input.');
    }
  }

  if (loading && materials.length === 0) {
    return (
      <div className="docs-container">
        <div className="docs-header">
          <div className="docs-title">
            <h1>Course materials</h1>
            <p>PDFs uploaded by your professor in Grading → Upload Materials appear here.</p>
          </div>
        </div>
        <div className="docs-loading">
          <div className="loading-spinner" />
          <p>Loading…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="docs-container">
      <div className="docs-header">
        <div className="docs-title">
          <h1>Course materials</h1>
          <p>
            Browse PDFs indexed for AI grading. Upload new files from{' '}
            <strong>Grading</strong> → <strong>Upload Materials</strong>.
          </p>
        </div>
      </div>

      <div className="docs-main docs-main--catalog">
        <aside className="docs-sidebar">
          <div className="sidebar-section">
            <div className="sidebar-title">Section</div>
            <button
              type="button"
              className={`docs-filter-btn ${sectionFilter === 'all' ? 'active' : ''}`}
              onClick={() => setSectionFilter('all')}
            >
              All sections
            </button>
            {sections.map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`docs-filter-btn ${sectionFilter === id ? 'active' : ''}`}
                onClick={() => setSectionFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="sidebar-section">
            <div className="sidebar-title">Quick actions</div>
            <button type="button" className="docs-action-btn" onClick={() => document.querySelector('.docs-search-input')?.focus()}>
              Search list
            </button>
            <button type="button" className="docs-action-btn" onClick={load}>
              Refresh
            </button>
          </div>

          <div className="sidebar-section">
            <div className="sidebar-title">Stats</div>
            <div className="sidebar-stats">
              <div className="stat-row">
                <span className="stat-label">Materials</span>
                <span className="stat-value">{materials.length}</span>
              </div>
              <div className="stat-row">
                <span className="stat-label">Chunks</span>
                <span className="stat-value">
                  {materials.reduce((s, m) => s + (m.chunk_count || 0), 0)}
                </span>
              </div>
            </div>
          </div>
        </aside>

        <div className="docs-catalog-body">
          <div className="docs-controls docs-controls--row">
            <div className="search-container">
              <input
                type="text"
                className="search-input docs-search-input"
                placeholder="Search by title, file, or section…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              <span className="search-icon">🔍</span>
            </div>
          </div>

          {error && (
            <div className="error-message">
              <p>⚠️ {error}</p>
              <p>Ensure the backend is running and PostgreSQL + Grading subsystem are configured.</p>
            </div>
          )}

          <div className="docs-split">
            <div className="docs-list-panel">
              {filtered.length === 0 ? (
                <div className="no-documents">
                  <p>No materials match your filters.</p>
                </div>
              ) : (
                <ul className="docs-material-list">
                  {filtered.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        className={`docs-material-row ${selectedId === m.id ? 'selected' : ''}`}
                        onClick={() => setSelectedId(m.id)}
                      >
                        <span className="docs-material-title">{m.title}</span>
                        <span className="docs-material-meta">
                          {m.section_code} · {m.file_name}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="docs-preview-panel">
              {previewUrl && selected ? (
                <>
                  <div className="docs-preview-toolbar">
                    <h2 className="docs-preview-title">{selected.title}</h2>
                    <div className="docs-preview-actions">
                      <button type="button" className="docs-toolbar-btn primary" onClick={openInNewTab}>
                        Open in new tab
                      </button>
                      <button type="button" className="docs-toolbar-btn" onClick={askAboutThis}>
                        Ask in Chat
                      </button>
                    </div>
                  </div>
                  <object
                    key={previewUrl}
                    data={previewUrl}
                    type="application/pdf"
                    className="docs-pdf-frame"
                    aria-label={selected.title}
                  >
                    <iframe
                      title={selected.title}
                      src={previewUrl}
                      className="docs-pdf-frame docs-pdf-frame--fallback"
                    />
                  </object>
                </>
              ) : (
                <div className="no-documents">
                  <p>Select a material to preview the PDF.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Docs;
