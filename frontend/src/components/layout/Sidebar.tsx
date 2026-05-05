import { Link } from '@tanstack/react-router';
import { Activity, LayoutDashboard } from 'lucide-react';

export function Sidebar() {
  return (
    <aside className="hidden w-56 shrink-0 border-r border-gray-800 bg-gray-900/60 p-4 md:block">
      <div className="mb-6 flex items-center gap-2 text-gray-100">
        <Activity className="h-5 w-5 text-red-400" />
        <span className="font-semibold">IMS</span>
      </div>
      <nav className="space-y-1">
        <Link
          to="/dashboard"
          activeProps={{ className: 'bg-gray-800 text-white' }}
          className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-gray-300 hover:bg-gray-800 hover:text-white"
        >
          <LayoutDashboard className="h-4 w-4" />
          Dashboard
        </Link>
      </nav>
    </aside>
  );
}
