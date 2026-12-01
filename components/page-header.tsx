import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  children,
  tourId,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
  tourId?: string;
}) {
  return (
    <div data-tour-page={tourId ?? ""} className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {description ? (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children ? <div className="flex items-center gap-2">{children}</div> : null}
    </div>
  );
}
