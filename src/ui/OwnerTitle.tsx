import { directionOf, joined } from '../lib/arabic';
import crown from './royal/crown.svg';
import diamond from './royal/diamond.svg';
import { Lion } from './PictureFrame';
import './royal/royal.css';

interface Props {
  name: string;
  /** The colour the owner chose for the letters; gold without one. */
  color?: string | null;
  className?: string;
  /** Lets light pass over the plate. For places that show the title once. */
  shine?: boolean;
}

/** The owner's name as a royal title. The server alone says who the owner is, so nobody else can wear it. */
export function OwnerTitle({ name, color, className = '', shine }: Props) {
  return (
    <span className={`royal ${className}`} style={color ? { ['--tone' as string]: color } : undefined}>
      <bdi dir={directionOf(name)} className="royal-name">{joined(name)}</bdi>
      {shine && <span aria-hidden="true" className="royal-sheen" />}
      <img src={diamond} alt="" className="royal-gem" />
      <img src={crown} alt="" className="royal-crown" />
      <Lion />
    </span>
  );
}
