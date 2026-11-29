import { Bone } from "@/components/Skeleton";

export default function ProposalLoading() {
  return (
    <div className="min-h-screen pb-16 pt-6 sm:pt-10" role="status" aria-label="Loading proposal">
      <div className="mx-auto max-w-[760px] px-4">
        <div className="mb-3 flex justify-between">
          <Bone className="h-4 w-40" />
          <Bone className="h-4 w-24" />
        </div>
        <div className="paper overflow-hidden rounded-2xl">
          <div className="px-7 pb-8 pt-9 sm:px-12 sm:pt-12">
            <div className="flex justify-between">
              <Bone className="h-4 w-44" />
              <Bone className="h-5 w-20" />
            </div>
            <Bone className="mt-5 h-10 w-4/5" />
            <Bone className="mt-3 h-4 w-64" />
          </div>
          <div className="mx-7 grid grid-cols-3 gap-4 rounded-xl border border-line p-4 sm:mx-12">
            <Bone className="h-10" />
            <Bone className="h-10" />
            <Bone className="h-10" />
          </div>
          <div className="space-y-8 px-7 py-10 sm:px-12">
            {[3, 4, 2].map((n, i) => (
              <div key={i}>
                <Bone className="h-5 w-28" />
                <div className="mt-3 space-y-2">
                  {Array.from({ length: n }).map((_, j) => (
                    <Bone key={j} className={`h-4 ${j === n - 1 ? "w-2/3" : "w-full"}`} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
