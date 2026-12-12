import type { Digest } from "@/lib/types";
import { prettyDay } from "@/lib/format";

/* Replaced by DayApp in Task 4. */
export default function DayPlaceholder({ digest }: { digest: Digest }) {
  return (
    <main>
      <h1>{prettyDay(digest.date)}</h1>
      {digest.sectors.map((s) => (
        <section key={s.id}>
          <h2>{s.name}</h2>
          <ul>{s.top.map((t) => <li key={t.url}>{t.title}</li>)}</ul>
        </section>
      ))}
    </main>
  );
}
