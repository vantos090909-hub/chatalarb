import crown from './royal/crown.svg';

/** The golden crown that opens the list of the owner, the staff, the titled and the VIPs. Everyone sees it. */
export const VipButton = ({ onClick }: { onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className="mb-1.5 flex min-h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-gold/60 bg-gold-deep text-sm font-bold text-gold hover:bg-raise focus-visible:-outline-offset-2"
  >
    <img src={crown} alt="" className="h-6" />
    كبار الشخصيات
  </button>
);
