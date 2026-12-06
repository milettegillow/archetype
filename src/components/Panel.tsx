import type { ReactNode } from "react";

type PanelProps = {
  title?: ReactNode;
  active?: boolean;
  /** Active panel whose input is done: full brightness, no pulsing glow. */
  settled?: boolean;
  className?: string;
  /** Content starts under the heading, with any spare height left at the bottom. */
  alignTop?: boolean;
  children: ReactNode;
};

export function Panel({
  title,
  active = false,
  settled = false,
  className = "",
  alignTop = false,
  children,
}: PanelProps) {
  const state = settled ? "" : active ? "panel-active" : "panel-inactive";
  return (
    <section className={`panel ${state} flex flex-col p-4 md:p-5 ${className}`}>
      <span aria-hidden className="rivet left-2" />
      <span aria-hidden className="rivet right-2" />
      {title ? (
        <h2
          className={`text-[20px] text-ink md:text-[22px] ${alignTop ? "mb-3 md:mb-5" : "mb-3"}`}
        >
          {title}
        </h2>
      ) : null}
      <div
        className={`flex flex-1 flex-col ${alignTop ? "justify-start" : "justify-center"}`}
      >
        {children}
      </div>
    </section>
  );
}
