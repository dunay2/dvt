/** Keep local sections within their existing protected route identity. */
const runSections = new Set(['summary', 'result', 'provenance', 'diagnostics']);

export function protectedRouteKey(
  location: Pick<Location, 'pathname' | 'search' | 'hash'>
): string {
  const query = new URLSearchParams(location.search);
  if (location.pathname === '/projects') {
    for (const key of ['section', 'tenant', 'project']) query.delete(key);
  } else if (
    /^\/runs\/[^/]+$/u.test(location.pathname) &&
    runSections.has(query.get('tab') ?? '')
  ) {
    // These sections render the same authorized snapshot. Keep the Run ID and scope in the key.
    query.delete('tab');
  } else {
    return location.pathname + location.search + location.hash;
  }
  const remainder = query.toString();
  return location.pathname + (remainder ? '?' + remainder : '') + location.hash;
}
