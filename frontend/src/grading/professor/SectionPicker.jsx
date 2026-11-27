import React from 'react';
import Icon from '../shared/Icon';

/** Course section switcher; collapses to a static label with one section. */
export default function SectionPicker({ sections, sectionId, onSectionChange }) {
  const current = sections.find((s) => s.id === sectionId);
  if (sections.length <= 1) {
    return current ? (
      <span className="g-section-chip"><Icon name="book" size={14} />{current.section_code} · {current.course_name}</span>
    ) : null;
  }
  return (
    <label className="g-select g-section-select">
      <Icon name="book" size={14} />
      <select value={sectionId || ''} onChange={(e) => onSectionChange(Number(e.target.value))} aria-label="Course section">
        {sections.map((s) => (
          <option key={s.id} value={s.id}>{s.section_code} · {s.course_name}</option>
        ))}
      </select>
      <Icon name="chevronDown" size={14} />
    </label>
  );
}
