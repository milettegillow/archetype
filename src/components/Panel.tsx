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
      className={`panel ${active ? "panel-active" : "panel-inactive"} flex flex-col p-5 ${className}`}
    >
      <span aria-hidden className="rivet left-2" />
      <span aria-hidden className="rivet right-2" />
      {title ? <h2 className="mb-3 text-[22px] text-ink">{title}</h2> : null}
      <div className="flex flex-1 flex-col justify-center">{children}</div>
    </section>
  );
}
