export const Badge = ({ count, urgent }: { count: number; urgent?: boolean }) => (
  <span className={`inline-block min-w-5 rounded-full px-1.5 text-center text-xs font-bold leading-5 ${urgent ? 'bg-[#d92d20] text-white' : 'bg-gold text-night'}`}>
    {count > 99 ? '99+' : count}
  </span>
);
