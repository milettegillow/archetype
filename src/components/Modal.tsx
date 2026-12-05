"use client";

import { useEffect, useRef, type ReactNode } from "react";

type ModalProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
};

/** A native <dialog> styled as a bronze panel. Mount it to open it. */
export function Modal({ title, onClose, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    // A close event can arrive late, after the dialog has been reopened
    // (React runs effects twice in development); ignore it then.
    const handleClose = () => {
      if (!dialog.open) onCloseRef.current();
    };
    dialog.addEventListener("close", handleClose);
    return () => {
      dialog.removeEventListener("close", handleClose);
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-title"
      className="modal m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-transparent p-0 text-ink md:m-auto md:h-auto md:max-h-[calc(100dvh-2rem)] md:w-[min(92vw,520px)]"
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close();
      }}
    >
      <div className="panel min-h-full rounded-none p-6 md:min-h-0 md:rounded-[14px]">
        <span aria-hidden className="rivet left-2" />
        <span aria-hidden className="rivet right-2" />
        <h2 id="modal-title" className="mb-4 text-[24px] text-ink">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}
