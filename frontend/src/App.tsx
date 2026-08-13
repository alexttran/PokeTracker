import { useQuery } from "@tanstack/react-query";

interface Health {
  status: string;
  service: string;
  time: string;
}

async function fetchHealth(): Promise<Health> {
  const res = await fetch("/api/health");
  if (!res.ok) {
    throw new Error(`Health check failed: ${res.status}`);
  }
  return (await res.json()) as Health;
}

export default function App() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
  });

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-8">
      <h1 className="text-2xl font-semibold">CardLedger</h1>
      <p className="text-slate-400">Pokémon TCG collection tracker — cost basis &amp; returns.</p>

      <section className="mt-6 rounded border border-slate-800 p-4">
        <h2 className="text-sm uppercase tracking-wide text-slate-500">Backend health</h2>
        {isLoading && <p className="text-slate-400">Checking…</p>}
        {isError && <p className="text-red-400">Backend unreachable</p>}
        {data && (
          <p className="text-emerald-400">
            {data.status} · {data.service}
          </p>
        )}
      </section>
    </main>
  );
}
