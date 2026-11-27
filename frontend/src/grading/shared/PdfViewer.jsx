import React from 'react';
import Icon from './Icon';

/** Inline PDF with an "open in new tab" escape hatch. */
export default function PdfViewer({ src, title, fileName, height }) {
  return (
    <div className="g-pdf" style={height ? { '--pdf-height': height } : undefined}>
      <div className="g-pdf-bar">
        <span className="g-pdf-name">
          <Icon name="file" size={14} />
          {fileName || title}
        </span>
        <a className="g-link" href={src} target="_blank" rel="noopener noreferrer">
          Open <Icon name="external" size={12} />
        </a>
      </div>
      <iframe key={src} title={title} src={src} className="g-pdf-frame" />
    </div>
  );
}
