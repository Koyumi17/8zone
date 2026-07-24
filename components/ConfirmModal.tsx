'use client';

import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';

type PromptOptions = { inputType?: 'password' | 'textarea'; placeholder?: string };
type ModalState = {
  isOpen: boolean;
  mode: 'confirm' | 'prompt';
  title: string;
  message: string;
  promptOptions: PromptOptions;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  resolve: (value: any) => void;
};

export type ConfirmModalContextType = {
  confirm: (message: string, title?: string) => Promise<boolean>;
  prompt: (message: string, title?: string, options?: PromptOptions) => Promise<string | null>;
};

const ConfirmModalContext = createContext<ConfirmModalContextType>({
  confirm: async () => false,
  prompt: async () => null,
});

export function useConfirmModal() {
  return useContext(ConfirmModalContext);
}

export function ConfirmModalProvider({ children }: { children: React.ReactNode }) {
  const [modal, setModal] = useState<ModalState>({
    isOpen: false,
    mode: 'confirm',
    title: '',
    message: '',
    promptOptions: {},
    resolve: () => undefined,
  });
  const [inputValue, setInputValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const confirm = useCallback(
    (message: string, title = '确认操作'): Promise<boolean> =>
      new Promise((resolve) => {
        setModal({ isOpen: true, mode: 'confirm', title, message, promptOptions: {}, resolve });
        setInputValue('');
      }),
    []
  );

  const prompt = useCallback(
    (message: string, title = '安全验证', options?: PromptOptions): Promise<string | null> =>
      new Promise((resolve) => {
        setModal({ isOpen: true, mode: 'prompt', title, message, promptOptions: options || {}, resolve });
        setInputValue('');
      }),
    []
  );

  const handleConfirm = useCallback(() => {
    if (modal.mode === 'prompt') {
      modal.resolve(inputValue);
    } else {
      modal.resolve(true);
    }
    setModal((prev) => ({ ...prev, isOpen: false }));
  }, [modal, inputValue]);

  const handleCancel = useCallback(() => {
    modal.resolve(modal.mode === 'prompt' ? null : false);
    setModal((prev) => ({ ...prev, isOpen: false }));
  }, [modal]);

  const handleOverlayClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.target === e.currentTarget) handleCancel();
    },
    [handleCancel]
  );

  useEffect(() => {
    if (modal.isOpen && modal.mode === 'prompt') {
      setTimeout(() => {
        if (modal.promptOptions.inputType === 'textarea') {
          textareaRef.current?.focus();
        } else {
          inputRef.current?.focus();
        }
      }, 100);
    }
  }, [modal.isOpen, modal.mode, modal.promptOptions.inputType]);

  useEffect(() => {
    if (!modal.isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCancel();
      // 不在 textarea 中按 Enter 时确认（允许换行）
      if (e.key === 'Enter' && modal.isOpen && !(e.target instanceof HTMLTextAreaElement)) handleConfirm();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [modal.isOpen, handleCancel, handleConfirm]);

  if (!modal.isOpen) {
    return (
      <ConfirmModalContext.Provider value={{ confirm, prompt }}>
        {children}
      </ConfirmModalContext.Provider>
    );
  }

  return (
    <ConfirmModalContext.Provider value={{ confirm, prompt }}>
      {children}
      {/* Modal overlay */}
      <div
        className="fixed inset-0 z-[200] flex items-center justify-center animate-overlay"
        style={{ background: 'rgba(0,0,0,0.5)' }}
        onClick={handleOverlayClick}
      >
        <div className="rounded-xl w-full max-w-md mx-4 p-8 animate-modal" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
          <h2 className="font-[family-name:var(--font-heading)] text-[24px] font-normal tracking-[-0.01em] mb-2" style={{ color: 'var(--color-ink)' }}>
            {modal.title}
          </h2>
          <p className="font-[family-name:var(--font-body)] text-[20px] leading-relaxed mb-6" style={{ color: 'var(--color-body)' }}>
            {modal.message}
          </p>

          {modal.mode === 'prompt' && modal.promptOptions.inputType === 'textarea' ? (
            <textarea
              ref={textareaRef}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              rows={3}
              className="w-full px-4 py-3 text-[20px] transition-all duration-200 mb-6 resize-none"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}
              placeholder={modal.promptOptions.placeholder || '请输入'}
            />
          ) : modal.mode === 'prompt' ? (
            <input
              ref={inputRef}
              type="password"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              className="w-full px-4 py-3 text-[20px] transition-all duration-200 mb-6"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', color: 'var(--color-ink)' }}
              placeholder="请输入密码"
            />
          ) : null}

          <div className="flex justify-end gap-3">
            <button
              onClick={handleCancel}
              className="inline-flex items-center justify-center h-10 px-5 rounded-lg text-[20px] font-medium transition-colors duration-200"
              style={{ background: 'var(--color-surface)', color: 'var(--color-body)' }}
            >
              取消
            </button>
            <button
              onClick={handleConfirm}
              disabled={modal.mode === 'prompt' && !inputValue}
              className="inline-flex items-center justify-center h-10 px-5 rounded-lg text-[20px] font-medium text-white transition-colors duration-200 disabled:opacity-50"
              style={{ background: 'var(--color-accent)' }}
            >
              确认
            </button>
          </div>
        </div>
      </div>
    </ConfirmModalContext.Provider>
  );
}
