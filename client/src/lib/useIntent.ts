import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Lets other screens deep-link into a workflow, e.g. `/examinations?do=create`.
 * Runs the matching handler once, then removes the parameter from the URL.
 */
export function useIntent(handlers: Record<string, () => void>) {
  const [params, setParams] = useSearchParams();
  const intent = params.get('do');

  useEffect(() => {
    if (!intent) return;
    handlers[intent]?.();
    const next = new URLSearchParams(params);
    next.delete('do');
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent]);
}
