export function DashboardSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading dashboard updates"
      className="flex flex-col gap-4 sm:gap-5"
    >
      <div className="h-[156px] rounded-2xl bg-[#E8E5DC] dash-skeleton" />

      <div className="h-[120px] rounded-2xl bg-[#FFFFFF] border border-[#141413]/8 p-5 flex flex-col gap-3">
        <div className="h-4 w-40 rounded-md bg-[#E8E5DC] dash-skeleton" />
        <div className="h-4 w-full max-w-md rounded-md bg-[#E8E5DC] dash-skeleton" />
        <div className="h-10 w-44 rounded-full bg-[#E8E5DC] dash-skeleton" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <div className="lg:col-span-7 rounded-2xl bg-[#FFFFFF] border border-[#141413]/8 p-5 flex flex-col gap-3">
          <div className="h-5 w-32 rounded-md bg-[#E8E5DC] dash-skeleton" />
          {[1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="h-[60px] rounded-xl bg-[#E8E5DC]/75 dash-skeleton"
            />
          ))}
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-[#FFFFFF] border border-[#141413]/8 p-5 flex flex-col gap-3.5">
          <div className="h-5 w-36 rounded-md bg-[#E8E5DC] dash-skeleton" />
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="flex flex-col gap-1.5">
              <div className="h-3.5 w-20 rounded-md bg-[#E8E5DC] dash-skeleton" />
              <div className="h-4 w-3/4 rounded-md bg-[#E8E5DC]/75 dash-skeleton" />
            </div>
          ))}
        </div>
      </div>

      <div className="h-[260px] rounded-2xl bg-[#FFFFFF] border border-[#141413]/8 p-5">
        <div className="h-5 w-28 rounded-md bg-[#E8E5DC] dash-skeleton mb-5" />
        <div className="h-[180px] rounded-xl bg-[#E8E5DC]/65 dash-skeleton" />
      </div>
    </div>
  );
}
