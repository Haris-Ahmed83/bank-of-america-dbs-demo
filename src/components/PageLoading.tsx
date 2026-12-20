export default function PageLoading({ label = "Loading page" }: { label?: string }) {
  const bars = [0, 1, 2, 3, 4, 5];
  const cards = [0, 1, 2, 3];
  const rows = [0, 1, 2, 3, 4];
  return (
    <div className="min-h-screen bg-[#F4F6FA]" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}...</span>
      <div className="h-16 sm:h-[76px] bg-white border-b border-slate-200/80 flex items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="h-7 w-44 rounded-lg bg-slate-200 animate-pulse motion-reduce:animate-none" />
        <div className="h-9 w-24 rounded-xl bg-slate-200 animate-pulse motion-reduce:animate-none" />
      </div>
      <div className="flex">
        <div className="hidden md:block w-[290px] bg-white border-r border-slate-200/80 min-h-[calc(100vh-76px)] p-5">
          <div className="space-y-3">
            {bars.map((i) => (
              <div key={i} className="h-11 rounded-xl bg-slate-100 animate-pulse motion-reduce:animate-none" />
            ))}
          </div>
        </div>
        <div className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-5 sm:py-8">
          <div className="max-w-[1400px] mx-auto">
            <div className="h-3 w-56 rounded bg-slate-200 animate-pulse motion-reduce:animate-none mb-4" />
            <div className="h-9 w-72 max-w-full rounded-lg bg-slate-200 animate-pulse motion-reduce:animate-none mb-7" />
            <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
              {cards.map((i) => (
                <div key={i} className="card p-5">
                  <div className="h-3 w-24 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
                  <div className="h-8 w-32 rounded bg-slate-200 animate-pulse motion-reduce:animate-none mt-3" />
                </div>
              ))}
            </div>
            <div className="card p-5 space-y-4">
              {rows.map((i) => (
                <div key={i} className="h-12 rounded-xl bg-slate-100 animate-pulse motion-reduce:animate-none" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
