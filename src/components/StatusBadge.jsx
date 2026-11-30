import { getStatusTone, humanizeEnum } from '../utils/format.js';

export default function StatusBadge({ status }) {
  return <span className={`status-badge tone-${getStatusTone(status)}`}>{humanizeEnum(status)}</span>;
}
