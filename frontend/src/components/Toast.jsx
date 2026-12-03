import { Icon } from '../lib/icons';
import useToast from '../store/toastStore';
import s from './Toast.module.css';

export default function Toast() {
  const message = useToast((st) => st.message);
  if (!message) return null;
  return <div className={s.toast} role="status"><Icon name="check" size="1em" /> {message}</div>;
}
