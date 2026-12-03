import { Icon } from '../lib/icons';
import { Link } from 'react-router-dom';
import s from '../pages/storefront.module.css';

/** "Back" link above a page title: a round arrow plus a label. */
export default function BackLink({ to, children }) {
  return (
    <Link to={to} className={s.back}>
      <span className={s.backIcon} aria-hidden="true">
        <Icon name="arrow-left" size={16} stroke={2.2} />
      </span>
      <span>{children}</span>
    </Link>
  );
}
