'use client';

import { useSyncExternalStore } from 'react';

const noopSubscribe = () => () => {};

export function DynamicYear({ fallback = 2026 }: { fallback?: number }) {
  const year = useSyncExternalStore(
    noopSubscribe,
    () => new Date().getFullYear(),
    () => fallback
  );

  return <span suppressHydrationWarning>{year}</span>;
}
