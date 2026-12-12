'use client';

import { useCallback, useEffect, useState } from 'react';

export type ZoneType = 'public' | 'private';

export interface Zone {
  id: string;
  name: string;
  type: ZoneType;
  comment: string;
  record_count: number;
  caller_reference: string;
  vpc_id: string | null;
  vpc_region: string | null;
  name_servers: string[] | null;
  created_at: string;
  updated_at: string;
}

export interface DnsRecord {
  id: number;
  zone_id: string;
  name: string;
  type: string;
  ttl: number;
  values: string[];
  routing_policy: string;
  created_at: string;
  updated_at: string;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const hasBody = init.body !== undefined;
  const res = await fetch(`/api${path}`, {
    method: init.method ?? 'GET',
    headers: hasBody ? { 'content-type': 'application/json' } : undefined,
    body: hasBody ? JSON.stringify(init.body) : undefined,
    credentials: 'same-origin',
  });
  if (res.status === 401 && path !== '/auth/login') {
    // Not a component, so no router here; a full reload to sign-in is what we want anyway.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new ApiError(res.status, err.code ?? 'Error', err.message ?? `Request failed with status ${res.status}`);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

/** GET `path` (skipped when null). Keeps the previous data while a reload is in flight. */
export function useApi<T>(path: string | null) {
  const [tick, setTick] = useState(0);
  const key = path === null ? null : `${path}#${tick}`;
  const [result, setResult] = useState<{ key: string; data?: T; error?: ApiError }>();

  useEffect(() => {
    if (path === null || key === null) return;
    let cancelled = false;
    api<T>(path).then(
      (data) => !cancelled && setResult({ key, data }),
      (error: ApiError) => !cancelled && setResult((prev) => ({ key, data: prev?.data, error })),
    );
    return () => {
      cancelled = true;
    };
  }, [path, key]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return {
    data: result?.data,
    error: result?.key === key ? result?.error : undefined,
    loading: key !== null && result?.key !== key,
    reload,
  };
}

/** Value that follows `value` after `ms` of quiet; used for server-side search. */
export function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

/** Route 53 shows names without the trailing root dot. */
export const displayName = (fqdn: string) => fqdn.replace(/\.$/, '');

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));
