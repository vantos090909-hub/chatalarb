export const Badge = ({ count }: { count: number }) => (
  <span className="min-w-5 rounded-full bg-gold px-1.5 text-center text-xs font-bold leading-5 text-night">
    {count > 99 ? '99+' : count}
  </span>
);
