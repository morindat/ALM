export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5 border-b border-paper-300/80 pb-7 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1 className="display mt-1.5 text-[30px] font-semibold leading-[1.1] text-ink-950 sm:text-[36px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-3 text-pretty text-[14px] leading-6 text-ink-900/60">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-paper-300 bg-paper-50/60 px-6 py-14 text-center">
      {icon ? (
        <div className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-paper-200 text-ink-900/50">
          {icon}
        </div>
      ) : null}
      <h2 className="display text-[20px] font-semibold text-ink-950">{title}</h2>
      <p className="mt-2 max-w-md text-pretty text-[13px] leading-6 text-ink-900/55">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="surface-muted px-4 py-3.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-900/55">{label}</p>
      <p className="display mt-1 text-[24px] font-semibold leading-none text-ink-950">{value}</p>
      {hint ? <p className="mt-1.5 text-[10px] text-ink-900/55">{hint}</p> : null}
    </div>
  );
}
