import React, { createContext, useCallback, useContext, useState } from 'react';
import Icon from './Icon';

const ToastContext = createContext(() => {});

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const notify = useCallback((message, tone = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div className="g-toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`g-toast g-toast--${t.tone}`}>
            <Icon name={t.tone === 'error' ? 'alert' : 'checkCircle'} size={16} />
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
