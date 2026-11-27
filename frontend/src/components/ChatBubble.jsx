import React, { useState } from 'react';
import clsx from 'clsx';
import copy from 'copy-to-clipboard';
import MarkdownRenderer from './MarkdownRenderer';
import { formatAnswer, isNoAnswer } from './answerFormat';

/** Bot answer body: rendered Markdown, cited materials, and a copy action. */
export function BotAnswer({ text, sourceTitles, streaming = false }) {
  const [copied, setCopied] = useState(false);

  if (!streaming && isNoAnswer(text)) {
    return (
      <div className="answer-empty">
        <strong>I couldn't find that in the course materials.</strong>
        <span>Try rephrasing, or ask about a topic covered in the uploaded slides.</span>
      </div>
    );
  }

  const { body, sources } = formatAnswer(text, sourceTitles, { streaming });

  function handleCopy() {
    copy(body);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <>
      <div className="message-text markdown-body">
        <MarkdownRenderer>{body}</MarkdownRenderer>
        {streaming && <span className="streaming-cursor">▍</span>}
      </div>
      {!streaming && sources.length > 0 && (
        <div className="answer-footer">
          {sources.length > 0 && (
            <div className="answer-sources">
              <span className="answer-sources-label">Sources</span>
              {sources.map((s) => (
                <span key={s.file} className="answer-source" title={s.file}>📄 {s.title}</span>
              ))}
            </div>
          )}
          <button type="button" className="answer-copy" onClick={handleCopy}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}
    </>
  );
}

function ChatBubble({ message, sourceTitles }) {
  const isUser = message.sender === 'user' || message.role === 'user';
  const text = message.text || message.content || '';

  return (
    <div className={clsx('message', isUser ? 'user-message' : 'bot-message')}>
      <div className="message-content">
        {isUser ? (
          <div className="message-text">{text}</div>
        ) : (
          <BotAnswer text={text} sourceTitles={sourceTitles} />
        )}
      </div>
    </div>
  );
}

export default ChatBubble;
