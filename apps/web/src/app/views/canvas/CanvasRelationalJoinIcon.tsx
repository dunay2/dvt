/** Owned concern: identify relational JOINs with intersecting sets, not a Git operation. */
const overlap = 'M12 6.52a6.5 6.5 0 0 1 0 10.96 6.5 6.5 0 0 1 0-10.96Z';
const regions = {
  intersection: overlap,
  left: 'M15 12a6.5 6.5 0 1 0-13 0 6.5 6.5 0 1 0 13 0Z',
  right: 'M22 12a6.5 6.5 0 1 0-13 0 6.5 6.5 0 1 0 13 0Z',
  union: 'M12 6.52a6.5 6.5 0 1 0 0 10.96 6.5 6.5 0 1 0 0-10.96Z',
  'left-only': 'M12 6.52a6.5 6.5 0 1 0 0 10.96 6.5 6.5 0 0 1 0-10.96Z',
  'right-only': 'M12 6.52a6.5 6.5 0 1 1 0 10.96 6.5 6.5 0 0 0 0-10.96Z',
  'left-semi': overlap,
  'right-semi': overlap,
} as const;

export type CanvasRelationalSetRegion = keyof typeof regions;

export function CanvasRelationalJoinIcon({
  className = 'size-4',
  region = 'intersection',
}: Readonly<{ className?: string; region?: CanvasRelationalSetRegion }>) {
  return (
    <svg
      aria-hidden="true"
      data-slot="relational-join-icon"
      data-region={region}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
    >
      <path d={regions[region]} fill="currentColor" fillOpacity=".45" />
      <circle
        cx="8.5"
        cy="12"
        r="6.5"
        stroke="currentColor"
        strokeWidth={region === 'left-semi' ? 2.4 : 1.6}
      />
      <circle
        cx="15.5"
        cy="12"
        r="6.5"
        stroke="currentColor"
        strokeWidth={region === 'right-semi' ? 2.4 : 1.6}
      />
    </svg>
  );
}
