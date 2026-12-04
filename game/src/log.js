// The discovery log: the running record of what the survey found, stamped with
// the mission day and clock. The HUD panel reads it straight from here.
export const LOG_MAX = 40;

export function createLog() {
  const entries = [];

  /** Append one line, stamped with the mission clock. Returns the entry. */
  function add(day, clockText, text) {
    const entry = { day, clock: clockText, text };
    entries.push(entry);
    if (entries.length > LOG_MAX) entries.shift();
    return entry;
  }

  /** The newest `count` entries, oldest first, for the HUD panel. */
  function recent(count) {
    return entries.slice(Math.max(0, entries.length - count));
  }

  function clear() {
    entries.length = 0;
  }

  return { entries, add, recent, clear };
}
