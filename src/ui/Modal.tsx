import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import styles from './Modal.module.css';

/**
 * Accessible modal built on the native <dialog>: `showModal()` makes the rest of the page inert
 * (focus is trapped), Escape maps to `onCancel`, and focus returns to the opener on close.
 */
export function Modal({ title, children, onCancel, describedBy, className, onKeyDown }: {
  title: string;
  children: ReactNode;
  onCancel?: () => void;
  describedBy?: string;
  className?: string;
  onKeyDown?: (event: KeyboardEvent<HTMLDialogElement>) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const cancelRef = useRef(onCancel);
  useEffect(() => {
    cancelRef.current = onCancel;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
    const onCancelEvent = (event: Event) => {
      event.preventDefault();
      cancelRef.current?.();
    };
    dialog.addEventListener('cancel', onCancelEvent);
    return () => {
      dialog.removeEventListener('cancel', onCancelEvent);
      if (dialog.open) dialog.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog ref={ref} className={`felt ${styles.dialog} ${className ?? ''}`} aria-labelledby={titleId} aria-describedby={describedBy} onKeyDown={onKeyDown}>
      <h2 id={titleId} className={styles.title}>{title}</h2>
      {children}
    </dialog>
  );
}
