import BackendConnectionStatus from '@/components/BackendConnectionStatus';

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col justify-between p-8 sm:p-12 md:p-16">
      <header className="flex items-center justify-between border-b border-zinc-800 pb-6">
        <div className="flex items-center space-x-3">
          <div className="h-8 w-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center font-mono font-bold text-emerald-400">
            CC
          </div>
          <span className="text-xl font-bold tracking-tight text-white">CAUSECHAIN</span>
        </div>
        <span className="text-xs uppercase tracking-widest font-mono text-zinc-400 px-3 py-1 rounded-full border border-zinc-800 bg-zinc-900">
          Phase 1: Foundation
        </span>
      </header>

      <main className="my-auto py-16 flex flex-col items-center text-center space-y-10 max-w-3xl mx-auto">
        <div className="space-y-4">
          <div className="inline-block px-3 py-1 text-xs font-mono font-medium text-emerald-400 bg-emerald-950/40 border border-emerald-800/40 rounded-full">
            The AI Decision Archaeologist
          </div>
          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-zinc-100">
            CAUSECHAIN
          </h1>
          <p className="text-lg sm:text-xl text-zinc-400 font-light leading-relaxed max-w-2xl mx-auto">
            Every decision has a reason. Every reason has evidence. Every consequence has a history.
          </p>
        </div>

        <div className="w-full pt-4">
          <BackendConnectionStatus />
        </div>
      </main>

      <footer className="border-t border-zinc-800 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-zinc-400 gap-4">
        <div>
          CAUSECHAIN &copy; 2026 &bull; Foundation Layer
        </div>
        <div className="font-mono">
          Next.js App Router &bull; Express TypeScript &bull; Antigravity IDE
        </div>
      </footer>
    </div>
  );
}
