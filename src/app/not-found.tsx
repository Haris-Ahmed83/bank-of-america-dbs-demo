import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-screen relative flex items-center justify-center px-4 py-16">
      <div className="bg-mesh" />
      <div className="bg-grid" />
      <div className="relative z-10 card p-8 sm:p-12 max-w-lg w-full text-center">
        <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#0047AB]">Bank of America Digital Banking</p>
        <p className="text-[64px] leading-none font-extrabold text-[#012169] mt-5" aria-hidden="true">404</p>
        <h1 className="page-title mt-3">Page not found</h1>
        <p className="page-subtitle">The page you are looking for does not exist or has been moved.</p>
        <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
          <Link href="/dashboard" className="btn btn-primary">Go to dashboard</Link>
          <Link href="/" className="btn btn-secondary">Go to home</Link>
        </div>
      </div>
    </main>
  );
}
