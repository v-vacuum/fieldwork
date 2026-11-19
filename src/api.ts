import { QueryClient, useMutation, useQuery } from "@tanstack/react-query";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Sent on every request; the server rejects writes without it so other sites can't trigger them. */
export const API_HEADERS = { "X-Requested-With": "fieldwork" };

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init?.method ?? (init?.body === undefined ? "GET" : "POST"),
    headers: { ...API_HEADERS, ...(init?.body === undefined ? {} : { "Content-Type": "application/json" }) },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(res.status, data?.error ?? `Request failed (${res.status}).`);
  }
  return res.json() as Promise<T>;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
    },
  },
});

export function useApi<T>(path: string | null) {
  return useQuery({
    queryKey: [path],
    queryFn: () => api<T>(path!),
    enabled: path != null,
  });
}

/**
 * Every figure is derived from event-level rows, so any write can change numbers on
 * any page. Mutations therefore refresh all cached queries.
 */
export function useAction<TInput, TOutput = unknown>(fn: (input: TInput) => Promise<TOutput>) {
  return useMutation({
    mutationFn: fn,
    // Not awaited: callers' own onSuccess should run before refetched data can unmount them.
    onSuccess: () => {
      void queryClient.invalidateQueries();
    },
  });
}
