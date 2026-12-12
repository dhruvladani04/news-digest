type Props = { last: boolean; paused: boolean; onPause(): void; onNext(): void; onStop(): void };

/** Pause, next and stop, in the probe while the briefing plays. */
export default function BriefControls({ last, paused, onPause, onNext, onStop }: Props) {
  return (
    <>
      <button type="button" className="btn" data-brief="pause" onClick={onPause}>{paused ? "Resume" : "Pause"}</button>
      <button type="button" className="btn" data-brief="next" onClick={onNext}>{last ? "Finish" : "Next story"}</button>
      <button type="button" className="btn" data-brief="stop" onClick={onStop}>Stop</button>
    </>
  );
}
