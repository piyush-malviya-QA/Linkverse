// Lightweight span/counter instrumentation for the link-capture pipeline.
//
// Exists so Phase-0 baselines are measured rather than guessed: without this you
// cannot tell a slow oEmbed endpoint from a slow HTML fetch in the field, and
// every later optimisation is unfalsifiable.
//
// Deliberately dependency-free (no react-native, no sentry) so the Node test
// harness can import it without the shim layer, and so it cannot become a
// startup cost. Disabled outside __DEV__ unless a caller opts in explicitly.

export interface Span {
  name: string;
  startMs: number;
  durationMs: number;
  /** Set when the span ended via `fail()` — carries the error's shape, not its message. */
  error?: string;
}

export interface Trace {
  label: string;
  startMs: number;
  durationMs: number;
  spans: Span[];
  /** Network requests actually dispatched (cache hits don't count). */
  requestCount: number;
  /**
   * Decoded response-body size in UTF-16 characters, summed across requests.
   *
   * NOT wire bytes. The transport decompresses before handing the body to JS,
   * so enabling gzip/brotli (plan 5.1) shrinks what crosses the network
   * WITHOUT changing this number. Use it to track how much HTML we parse and
   * whether early-abort budgets hold; to measure actual wire bytes the native
   * module has to report received-byte counts, which it does not today.
   */
  decodedChars: number;
  /** Free-form facts a stage wants on the record, e.g. which fetch path ran. */
  notes: Record<string, string | number | boolean>;
}

const now = (): number =>
  typeof globalThis.performance?.now === 'function' ? globalThis.performance.now() : Date.now();

let enabled = typeof __DEV__ !== 'undefined' ? __DEV__ : false;

/** Force instrumentation on/off. The test harness turns it on explicitly. */
export function setPerfEnabled(value: boolean): void {
  enabled = value;
}

export function isPerfEnabled(): boolean {
  return enabled;
}

// A single active trace rather than a stack or an async-scoped context.
// Hermes has no AsyncLocalStorage, so there is no way to attribute a span to
// the right trace once two analyzeLink calls overlap. That is acceptable
// because the paths we care about measuring (quicksave, addlink) run exactly
// one analysis at a time; the import path deliberately runs 6 concurrently and
// is therefore not traced.
//
// Consequence for callers: withTrace returns `trace: null` when another trace
// is already open, rather than silently mixing spans from two analyses. The
// harness surfaces that as `traced: false` instead of reporting zeros as if
// they were measurements.
let active: Trace | null = null;

/**
 * Collect every span/counter emitted during `fn` into one trace.
 * Returns the trace alongside the result so callers can report without globals.
 */
export async function withTrace<T>(
  label: string,
  fn: () => Promise<T>,
): Promise<{ result: T; trace: Trace | null }> {
  if (!enabled) return { result: await fn(), trace: null };

  // Nested traces would silently steal spans from the outer one; ignore them.
  if (active) return { result: await fn(), trace: null };

  const trace: Trace = {
    label,
    startMs: now(),
    durationMs: 0,
    spans: [],
    requestCount: 0,
    decodedChars: 0,
    notes: {},
  };
  active = trace;
  try {
    const result = await fn();
    return { result, trace };
  } finally {
    trace.durationMs = now() - trace.startMs;
    active = null;
  }
}

/**
 * Time an async stage. Records the span even when `fn` rejects, because the
 * failure paths are exactly the ones that dominate p95.
 */
export async function span<T>(name: string, fn: () => Promise<T>): Promise<T> {
  if (!enabled || !active) return fn();
  const trace = active;
  const startMs = now();
  const entry: Span = { name, startMs: startMs - trace.startMs, durationMs: 0 };
  trace.spans.push(entry);
  try {
    return await fn();
  } catch (e) {
    entry.error = errorLabel(e);
    throw e;
  } finally {
    entry.durationMs = now() - startMs;
  }
}

/** Time a synchronous stage — the HTML parse is CPU-bound and worth separating. */
export function spanSync<T>(name: string, fn: () => T): T {
  if (!enabled || !active) return fn();
  const trace = active;
  const startMs = now();
  const entry: Span = { name, startMs: startMs - trace.startMs, durationMs: 0 };
  trace.spans.push(entry);
  try {
    return fn();
  } catch (e) {
    entry.error = errorLabel(e);
    throw e;
  } finally {
    entry.durationMs = now() - startMs;
  }
}

/**
 * One dispatched network request, with the decoded body size it returned.
 * `chars` is String.length (UTF-16 units), not bytes - see `decodedChars`.
 */
export function recordRequest(chars: number): void {
  if (!enabled || !active) return;
  active.requestCount += 1;
  active.decodedChars += Number.isFinite(chars) ? chars : 0;
}

/** Attach a fact to the current trace (which path ran, which UA won, …). */
export function note(key: string, value: string | number | boolean): void {
  if (!enabled || !active) return;
  active.notes[key] = value;
}

/**
 * A stable, low-cardinality label for an error — the native module's `code`
 * where it has one, otherwise the constructor name. Never the message: those
 * carry URLs and user data, and this value ends up in reports.
 */
function errorLabel(e: unknown): string {
  const err = e as { code?: string; name?: string } | undefined;
  if (typeof err?.code === 'string' && err.code) return err.code;
  if (typeof err?.name === 'string' && err.name) return err.name;
  return 'Error';
}

/** Human-readable one-trace summary, for dev console use. */
export function formatTrace(trace: Trace): string {
  const head =
    `${trace.label} — ${trace.durationMs.toFixed(0)}ms, ` +
    `${trace.requestCount} req, ${(trace.decodedChars / 1024).toFixed(1)}K chars decoded`;
  const rows = trace.spans.map(
    (s) =>
      `  ${String(Math.round(s.startMs)).padStart(6)}ms +${String(Math.round(s.durationMs)).padStart(6)}ms  ` +
      `${s.name}${s.error ? `  [${s.error}]` : ''}`,
  );
  const notes = Object.entries(trace.notes).map(([k, v]) => `  · ${k}=${String(v)}`);
  return [head, ...rows, ...notes].join('\n');
}
