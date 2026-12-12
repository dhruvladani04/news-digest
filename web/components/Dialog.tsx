import { useEffect, useRef } from "react";

/* A modal <dialog> that is open while `open` is true. Esc, the Close button
   and a click on the backdrop all call onClose. */
export default function Dialog({ open, onClose, labelledBy, className, children }: {
  open: boolean; onClose(): void; labelledBy: string; className?: string; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby={labelledBy}
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      {open ? children : null}
    </dialog>
  );
}
