import type { Issue } from '@/core/closet/types';
import { Icon } from './Icon';

export function IssueList({ issues, okText }: { issues: Issue[]; okText?: string }) {
  if (!issues.length) {
    return okText ? (
      <div className="issue ok">
        <Icon name="check" size={16} /> {okText}
      </div>
    ) : null;
  }
  return (
    <div className="issues">
      {issues.map((i, k) => (
        <div key={k} className={`issue ${i.level}`}>
          <Icon name="warn" size={16} /> {i.message}
        </div>
      ))}
    </div>
  );
}
