export function* wait (frames: number): Generator<void, void, unknown> {
  for (let i = 0; i < frames; ++i) {
    yield
  }
}