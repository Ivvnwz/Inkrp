import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

type ProfileModalProps = {
  title: string;
  open: boolean;
  onClose(): void;
  children: ReactNode;
  footer?: ReactNode;
};

export function ProfileModal({ title, open, onClose, children, footer }: ProfileModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="profile-modal"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="profile-modal-content">
        <header className="profile-modal-header">
          <h2>{title}</h2>
          <button type="button" className="secondary-button" onClick={onClose}>Close</button>
        </header>
        <div className="profile-modal-body">{children}</div>
        {footer && <footer className="profile-modal-footer">{footer}</footer>}
      </div>
    </dialog>
  );
}
