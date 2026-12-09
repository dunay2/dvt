type AppBrandMarkProps = Readonly<{ className?: string }>;

export default function AppBrandMark({ className }: AppBrandMarkProps) {
  return <img src="/favicon/raven-mark.png" alt="" aria-hidden="true" className={className} />;
}
