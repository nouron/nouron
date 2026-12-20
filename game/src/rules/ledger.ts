// Observer for the playtest bot's Regolith balance: every booking names its source or sink.
// Off unless a recorder is set; it never touches the game state.
type Recorder = (tag: string, delta: number) => void;

let recorder: Recorder | null = null;

export function recordRegolith(next: Recorder | null): void {
  recorder = next;
}

export function booked(tag: string, delta: number): void {
  if (delta !== 0) recorder?.(tag, delta);
}
