export function getMediaQuery(query: string): MediaQueryList | undefined {
  try {
    return window.matchMedia?.(query);
  } catch {
    return undefined;
  }
}
