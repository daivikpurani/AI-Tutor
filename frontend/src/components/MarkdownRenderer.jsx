import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import 'highlight.js/styles/github-dark.css';

// No rehype-raw: answers are model output, so raw HTML in them must stay inert text.
function MarkdownRenderer({ children }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeHighlight]}
      components={{
        // react-markdown 9 dropped the `inline` prop: block code has a language class or spans lines
        pre({ children: preChildren }) {
          return <>{preChildren}</>;
        },
        code({ className, children: codeChildren, node, ...props }) {
          const isBlock = /language-/.test(className || '') || String(codeChildren).includes('\n');
          return isBlock ? (
            <pre className="code-block">
              <code className={className} {...props}>
                {codeChildren}
              </code>
            </pre>
          ) : (
            <code className="inline-code" {...props}>
              {codeChildren}
            </code>
          );
        },
        table({ children: tableChildren }) {
          return (
            <div className="table-wrapper">
              <table className="markdown-table">{tableChildren}</table>
            </div>
          );
        },
        blockquote({ children: quoteChildren }) {
          return <blockquote className="markdown-blockquote">{quoteChildren}</blockquote>;
        },
        a({ children: linkChildren, node, ...props }) {
          return <a {...props} target="_blank" rel="noopener noreferrer">{linkChildren}</a>;
        },
      }}
    >
      {children}
    </ReactMarkdown>
  );
}

export default MarkdownRenderer;
