/* The two channels, and the topic cluster when the day has one. No arcs or
   glides: the data for those doesn't exist yet (spec -> Later). */
export default function Legend({ topics }: { topics: boolean }) {
  return (
    <div className="legend" aria-hidden="true">
      <div>
        <svg width="22" height="22" viewBox="0 0 22 22"><rect x="3" y="12" width="5" height="8" fill="#00C48C" /><rect x="12" y="2" width="5" height="18" fill="#FF3D8B" /></svg>
        Height: outlets that ran it
      </div>
      <div>
        <svg width="22" height="22" viewBox="0 0 22 22"><rect x="8" y="6" width="6" height="14" fill="#3D7BFF" /><rect x="8" y="4" width="6" height="3" fill="#FFE1A0" /><circle cx="11" cy="4" r="4.5" fill="#FFD27A" opacity=".45" /></svg>
        Glow: the digest&apos;s rank
      </div>
      {topics ? (
        <div>
          <svg width="22" height="22" viewBox="0 0 22 22"><rect x="3" y="9" width="4" height="11" fill="#00C48C" /><rect x="9" y="5" width="4" height="15" fill="#00C48C" /><rect x="15" y="11" width="4" height="9" fill="#00C48C" /></svg>
          Cluster: one topic, several stories
        </div>
      ) : null}
    </div>
  );
}
