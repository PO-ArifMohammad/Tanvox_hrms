import { label, tone as toneOf } from '../lib/labels';
import './StatusStamp.css';

/** Pass an API enum (`status="ON_TRACK"`) or free text with an explicit tone. */
export default function StatusStamp({ status, children, tone }) {
  const text = children ?? label(status);
  return (
    <span className={`stamp stamp--${tone ?? toneOf(status)}`}>
      <span className="stamp__label">{text}</span>
    </span>
  );
}
