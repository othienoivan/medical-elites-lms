export const STUDY_IDLE_MS = 120_000;
export const STUDY_SAMPLE_MS = 5_000;

/** A backgrounded, idle or suspended tab cannot claim its elapsed wall time. */
export function isActiveStudySample(visible: boolean, playing: boolean, idleMs: number, elapsedMs: number) {
  return visible && (playing || idleMs <= STUDY_IDLE_MS) && elapsedMs >= 0 && elapsedMs <= STUDY_SAMPLE_MS * 2;
}
