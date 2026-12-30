const BYTES_PER_MB = 1024 * 1024;

/** Upload limit for the reference documents attached in Fill and Transplant. */
export const MAX_REFERENCE_BYTES = 10 * BYTES_PER_MB;

/** Format a byte limit for display, e.g. "10MB" or "2.5MB". */
export function formatMegabytes(bytes: number): string {
  return `${Number((bytes / BYTES_PER_MB).toFixed(1))}MB`;
}

/** The message to show when a file is over `maxBytes`, or null when it is allowed. */
export function fileSizeError(size: number, maxBytes?: number): string | null {
  if (maxBytes === undefined || size <= maxBytes) return null;
  return `This file is over the ${formatMegabytes(maxBytes)} limit. Choose a smaller file.`;
}
