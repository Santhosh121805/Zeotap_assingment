import { useEffect, useState } from 'react';
import { format } from 'date-fns';

export function Header() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <header className="flex flex-col gap-2 border-b border-gray-800 bg-gray-900/80 px-6 py-4 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
      <h1 className="text-xl font-bold tracking-tight text-gray-100">IMS Dashboard</h1>
      <div className="flex items-center gap-4 text-sm text-gray-300">
        <span className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500" />
          </span>
          Live
        </span>
        <span className="font-mono text-gray-400">{format(now, 'PPpp')}</span>
      </div>
    </header>
  );
}
