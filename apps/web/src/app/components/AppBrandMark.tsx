import { cn } from './ui/utils';

type AppBrandMarkProps = Readonly<{ className?: string }>;

export default function AppBrandMark({ className }: AppBrandMarkProps) {
  return <span aria-hidden="true" className={cn('raven-brand-mark', className)} />;
}
