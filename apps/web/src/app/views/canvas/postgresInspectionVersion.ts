/** PostgreSQL inspection routes report server_version_num. Keep dotted fixture versions intact. */
export function postgresInspectionVersion(version: string): string {
  if (!/^\d{6}$/.test(version)) return version;
  const n = Number(version);
  return Math.floor(n / 10000) + '.' + (n % 10000);
}
