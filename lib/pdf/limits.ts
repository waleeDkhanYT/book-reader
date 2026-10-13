export interface DeviceLimits {
  readonly maxFileSize: number; // in bytes
  readonly maxPages: number;
  readonly textureLongEdgeCap: number; // in px
  readonly textureCacheBudget: number; // in bytes
}

export const DESKTOP_LIMITS: DeviceLimits = {
  maxFileSize: 100 * 1024 * 1024, // 100 MB
  maxPages: 1500,
  textureLongEdgeCap: 2048,
  textureCacheBudget: 160 * 1024 * 1024, // 160 MB
};

export const MOBILE_LIMITS: DeviceLimits = {
  maxFileSize: 40 * 1024 * 1024, // 40 MB
  maxPages: 1500,
  textureLongEdgeCap: 1536,
  textureCacheBudget: 80 * 1024 * 1024, // 80 MB
};

/**
 * Detects if the current environment is mobile-like based on:
 * - coarse pointer (touch primary)
 * - viewport width < 768px
 * - navigator.deviceMemory <= 4 GB (when supported)
 */
export function isMobileLike(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  const hasCoarsePointer = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const isNarrowWidth = window.innerWidth < 768;

  // navigator.deviceMemory is an experimental Device Memory API property
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : undefined;
  const isLowMemory = typeof nav?.deviceMemory === 'number' && nav.deviceMemory <= 4;

  return Boolean(hasCoarsePointer || isNarrowWidth || isLowMemory);
}

/**
 * Returns the appropriate limits based on the current device profile.
 */
export function getLimits(mobileLike?: boolean): DeviceLimits {
  const isMobile = mobileLike !== undefined ? mobileLike : isMobileLike();
  return isMobile ? MOBILE_LIMITS : DESKTOP_LIMITS;
}
