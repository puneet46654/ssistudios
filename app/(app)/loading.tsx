import { Skeleton } from '@/components/ui/misc';

// Instant placeholder for workspace pages without their own skeleton (converter, QR code, profile).
export default function Loading() {
  return (
    <div className="space-y-4 sm:space-y-5 lg:space-y-6" aria-busy="true" aria-label="Loading">
      <div>
        <Skeleton className="h-8 w-64" />
        <Skeleton className="mt-2 h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}
