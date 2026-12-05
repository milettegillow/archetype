import type { ReactNode } from "react";

type PanelProps = {
  title?: string;
  active?: boolean;
  className?: string;
  children: ReactNode;
};

export function Panel({ title, active = false, className = "", children }: PanelProps) {
  return (
    <section
      className={`panel ${active ? "panel-active" : "panel-inactive"} px-7 pb-8 pt-9 ${className}`}
    >
      <span aria-hidden className="rivet left-3" />
      <span aria-hidden className="rivet right-3" />
      {title ? <h2 className="mb-6 text-[30px] text-ink">{title}</h2> : null}
      {children}
    </section>
  );
}
