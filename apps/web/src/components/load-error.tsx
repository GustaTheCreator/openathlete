import { Button } from '@/components/ui/button';
import { m } from '@/paraglide/messages';

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex min-h-[50vh] flex-col items-center justify-center gap-3 p-4 text-center"
    >
      <p className="text-sm text-muted-foreground">{m.load_failed()}</p>
      <Button variant="outline" className="h-11" onClick={onRetry}>
        {m.retry()}
      </Button>
    </div>
  );
}
