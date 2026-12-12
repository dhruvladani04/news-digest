import { useState } from "react";
import { prettyDay } from "@/lib/format";
import { track } from "@/lib/track";
import Dialog from "./Dialog";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

type Props = { date: string | null; onClose(): void };

export default function ShareSheet({ date, onClose }: Props) {
  return (
    <Dialog open={!!date} onClose={onClose} labelledBy="shareTitle" className="share">
      {date ? <Sheet key={date} date={date} onClose={onClose} /> : null}
    </Dialog>
  );
}

function Sheet({ date, onClose }: { date: string; onClose(): void }) {
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState(false);
  const [noImage, setNoImage] = useState(false);
  const link = `${location.origin}${BASE}/${date}/?from=share`; // marks arrivals for share_arrival
  const img = `/share/${date}.png`;
  const canShare = typeof navigator !== "undefined" && !!navigator.share;

  async function copy() {
    try {
      // some browsers leave the promise pending instead of refusing; give up after 2 s
      await Promise.race([
        navigator.clipboard.writeText(link),
        new Promise((_, no) => setTimeout(() => no(new Error("clipboard timeout")), 2000)),
      ]);
      setCopied(true);
      setStatus("Link copied.");
      track("share", { method: "copy" });
    } catch {
      setStatus(`Copy this link: ${link}`);
    }
  }
  async function share() {
    try {
      await navigator.share({ title: `Daily Digest for ${prettyDay(date)}`, url: link });
      track("share", { method: "native" });
      onClose();
    } catch { /* closing the system share sheet is not an error */ }
  }

  return (
    <div className="pb">
      <div className="ph">
        <p>Share this day</p>
        <button type="button" className="btn" onClick={onClose}>Close</button>
      </div>
      <h3 id="shareTitle">The digest for {prettyDay(date)}</h3>
      {noImage ? null : (
        // eslint-disable-next-line @next/next/no-img-element -- a static file drawn by share/build.mjs, outside the Next app
        <img className="share-img" src={img} width={1200} height={630} onError={() => setNoImage(true)}
          alt={`Share picture for ${prettyDay(date)}: one block of columns per sector, column height showing how many outlets carried each story.`} />
      )}
      <p className="share-note">
        {noImage
          ? "The picture for this day is drawn when the site deploys, so it is not available here. The link still works."
          : "Posts of this link show the picture above."}
      </p>
      <p className="share-link"><a href={link}>{link}</a></p>
      <div className="share-acts">
        {canShare ? <button type="button" className="btn go" onClick={share}>Share…</button> : null}
        <button type="button" className="btn" onClick={copy}>{copied ? "Copied" : "Copy link"}</button>
        {noImage ? null : (
          <a className="btn" href={img} download={`daily-digest-${date}.png`} onClick={() => track("share", { method: "download" })}>
            Download image
          </a>
        )}
      </div>
      <p className="share-status" role="status" aria-live="polite">{status}</p>
    </div>
  );
}
