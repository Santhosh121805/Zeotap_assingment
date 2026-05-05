import { CheckCircle2 } from 'lucide-react';
import type { ReactNode } from 'react';

export function EmptyState({
  title = 'No active incidents',
  description,
  icon,
}: {
  title?: string;
  description?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="mb-4 text-green-400">
        {icon ?? <CheckCircle2 className="h-12 w-12" />}
      </div>
      <h3 className="text-lg font-semibold text-gray-100">{title}</h3>
      {description && <p className="mt-1 text-sm text-gray-400">{description}</p>}
    </div>
  );
}
