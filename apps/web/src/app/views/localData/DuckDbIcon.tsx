/** Render the supplied DuckDB dark-mode mark at navigation size. */
import type { LucideProps } from 'lucide-react';
import { forwardRef } from 'react';

import icon from './DuckDB_icon-darkmode.svg';

export const DuckDbIcon = forwardRef<SVGSVGElement, LucideProps>(function DuckDbIcon(props, ref) {
  return (
    <svg {...props} ref={ref} viewBox="0 0 24 24">
      <image href={icon} width="24" height="24" />
    </svg>
  );
});
