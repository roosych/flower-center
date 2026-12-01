import { Button } from "@/components/ui/button";

/** A short message card on the pages before sign-in: what happened, what to do next. */
export function AuthNotice({
  title,
  children,
  action,
}: {
  title: string;
  children?: React.ReactNode;
  action?: { label: string; href: string };
}) {
  return (
    <div className="w-full space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      {children && <div className="space-y-2 text-sm text-muted-foreground">{children}</div>}
      {action && (
        <Button nativeButton={false} render={<a href={action.href} />} className="w-full">
          {action.label}
        </Button>
      )}
    </div>
  );
}
