import React, { useEffect } from 'react';

interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** 'danger' untuk aksi yang menghapus data, 'primary' untuk aksi aman */
  tone?: 'danger' | 'primary';
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
  tone = 'danger',
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-[60] !m-0 flex items-center justify-center bg-black/60 p-4">
      <div role="alertdialog" aria-modal="true" aria-label={title} className="card w-full max-w-md space-y-3">
        <h2 className="text-lg font-extrabold">{title}</h2>
        <p className="text-sm text-muted">{message}</p>
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <button autoFocus onClick={onCancel} className="btn-secondary">
            Batal
          </button>
          <button onClick={onConfirm} className={tone === 'danger' ? 'btn-danger' : 'btn-primary'}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
