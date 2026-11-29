import { Bone } from "@/components/Skeleton";

export default function DashboardLoading() {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]" role="status" aria-label="Loading your proposals">
      <aside className="hidden border-r border-line bg-desk-2 p-5 lg:block">
        <Bone className="h-7 w-28" />
        <Bone className="mt-6 h-4 w-36" />
        <Bone className="mt-6 h-9 w-full" />
        <div className="mt-4 space-y-2">
          <Bone className="h-9 w-full" />
          <Bone className="h-9 w-full" />
          <Bone className="h-9 w-full" />
        </div>
      </aside>
      <main className="px-5 py-6 lg:px-8">
        <Bone className="h-8 w-40" />
        <Bone className="mt-2 h-4 w-80 max-w-full" />
        <div className="mt-6 grid gap-6 xl:grid-cols-[360px_1fr]">
          <div className="paper space-y-0 overflow-hidden rounded-xl">
            <div className="flex gap-2 border-b border-line-soft p-3">
              <Bone className="h-6 w-12" />
              <Bone className="h-6 w-16" />
              <Bone className="h-6 w-16" />
            </div>
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="border-b border-line-soft px-4 py-4 last:border-0">
                <div className="flex justify-between">
                  <Bone className="h-4 w-32" />
                  <Bone className="h-4 w-16" />
                </div>
                <Bone className="mt-2 h-3.5 w-44" />
                <div className="mt-3 flex justify-between">
                  <Bone className="h-5 w-16" />
                  <Bone className="h-3.5 w-20" />
                </div>
              </div>
            ))}
          </div>
          <div>
            <Bone className="h-5 w-32" />
            <Bone className="mt-3 h-8 w-80 max-w-full" />
            <Bone className="mt-2 h-4 w-48" />
            <div className="paper mt-5 grid grid-cols-4 gap-4 rounded-xl p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex gap-3">
                  <Bone className="h-6 w-6 rounded-full" />
                  <div className="flex-1">
                    <Bone className="h-4 w-16" />
                    <Bone className="mt-1.5 h-3 w-20" />
                  </div>
                </div>
              ))}
            </div>
            <div className="paper mt-5 space-y-4 rounded-xl p-5">
              <Bone className="h-5 w-20" />
              <div className="grid gap-4 md:grid-cols-2">
                <Bone className="h-10 w-full" />
                <Bone className="h-10 w-full" />
              </div>
              <Bone className="h-20 w-full" />
            </div>
          </div>
        </div>
      </main>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
