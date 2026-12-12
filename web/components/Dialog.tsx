import { useEffect, useRef } from "react";

/* A modal <dialog> that is open while `open` is true. Esc, the Close button
   and a click on the backdrop all call onClose. */
export default function Dialog({ open, onClose, labelledBy, className, children }: {
  open: boolean; onClose(): void; labelledBy: string; className?: string; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const downOnBackdrop = useRef(false); // a text selection that ends on the backdrop must not close it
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
      onPointerDown={(e) => { downOnBackdrop.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (e.target === e.currentTarget && downOnBackdrop.current) onClose(); }}
    >
      {open ? children : null}
    </dialog>
  );
}
