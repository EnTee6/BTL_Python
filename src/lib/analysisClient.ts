import { useEffect, useState } from 'react';

export type AnalysisAction = 'teams' | 'clustering' | 'valuation' | 'simulation';

export async function requestAnalysis<T>(action: AnalysisAction, payload: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/analysis/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    throw new Error(data?.error ?? 'Không tải được kết quả phân tích.');
  }
  return data as T;
}

export function useAnalysis<T>(action: AnalysisAction, payload: object, delay = 0) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ payload: object; attempt: number; data?: T; error?: string }>();

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      requestAnalysis<T>(action, payload, controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) setState({ payload, attempt, data });
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          const detail = error instanceof Error ? error.message : 'Không tải được kết quả phân tích.';
          setState({ payload, attempt, error: detail });
        });
    }, delay);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [action, payload, attempt, delay]);

  const current = state?.payload === payload && state.attempt === attempt ? state : undefined;
  return { data: current?.data, error: current?.error, retry: () => setAttempt((n) => n + 1) };
}
