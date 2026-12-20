"use client";
import { useEffect } from "react";
import "./globals.css";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <title>Something went wrong - Bank of America</title>
        <main className="min-h-screen relative flex items-center justify-center px-4 py-16">
          <div className="bg-mesh" />
          <div className="bg-grid" />
          <div className="relative z-10 card p-8 sm:p-12 max-w-lg w-full text-center" role="alert">
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#0047AB]">Bank of America Digital Banking</p>
            <p className="text-[64px] leading-none font-extrabold text-[#012169] mt-5" aria-hidden="true">500</p>
            <h1 className="page-title mt-3">Something went wrong</h1>
            <p className="page-subtitle">An unexpected error occurred. Please try again.</p>
            <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
              <button type="button" onClick={() => retry()} className="btn btn-primary">Try again</button>
              <a href="/" className="btn btn-secondary">Go to home</a>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
