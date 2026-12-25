export function DashboardSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading dashboard updates"
      className="flex flex-col gap-3.5"
    >
      <div className="h-[122px] rounded-2xl bg-[#E8E5DC] dash-skeleton" />

      <div className="h-[96px] rounded-2xl yaadse-card p-4 flex flex-col gap-2.5">
        <div className="h-3.5 w-36 rounded-md bg-[#E8E5DC] dash-skeleton" />
        <div className="h-3.5 w-full max-w-md rounded-md bg-[#E8E5DC] dash-skeleton" />
        <div className="h-8 w-36 rounded-full bg-[#E8E5DC] dash-skeleton" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div className="lg:col-span-7 rounded-2xl yaadse-card p-4 flex flex-col gap-2.5">
          <div className="h-4 w-28 rounded-md bg-[#E8E5DC] dash-skeleton" />
          {[1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="h-[44px] rounded-lg bg-[#E8E5DC]/75 dash-skeleton"
            />
          ))}
        </div>

        <div className="lg:col-span-5 rounded-2xl yaadse-card-sand p-4 flex flex-col gap-3">
          <div className="h-4 w-32 rounded-md bg-[#DCD8CD] dash-skeleton" />
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="flex flex-col gap-1">
              <div className="h-3 w-16 rounded-md bg-[#DCD8CD] dash-skeleton" />
              <div className="h-3.5 w-3/4 rounded-md bg-[#DCD8CD]/75 dash-skeleton" />
            </div>
          ))}
        </div>
      </div>

      <div className="h-[224px] rounded-2xl yaadse-card p-4">
        <div className="h-4 w-24 rounded-md bg-[#E8E5DC] dash-skeleton mb-4" />
        <div className="h-[156px] rounded-xl bg-[#E8E5DC]/65 dash-skeleton" />
      </div>
    </div>
  );
}
