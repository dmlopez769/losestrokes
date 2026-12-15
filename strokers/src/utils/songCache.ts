type Entry = { promise: Promise<string | null>; url: string | null };

/**
 * Downloads song previews ahead of their round, so a round's song plays from
 * memory the moment it starts instead of waiting on Apple's servers.
 */
export class SongCache {
  private entries = new Map<string, Entry>();

  /**
   * Downloads these previews, in order, four at a time. Resolves once each has
   * downloaded or failed; `onDone` counts them off as they finish.
   */
  preload(urls: string[], onDone?: () => void): Promise<void> {
    const queue = urls.filter((u) => !this.entries.has(u));
    // Register every URL now so get() can wait on any of them.
    const jobs = queue.map((u) => {
      let start!: () => void;
      const started = new Promise<void>((r) => (start = r));
      const entry: Entry = { url: null, promise: started.then(() => this.download(u, entry)) };
      this.entries.set(u, entry);
      return { start, entry };
    });
    const worker = async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        job.start();
        await job.entry.promise;
      }
    };
    for (let i = 0; i < 4; i++) worker();
    return Promise.all(urls.map((u) => this.entries.get(u)!.promise.then(() => onDone?.()))).then(() => undefined);
  }

  /**
   * The playable URL for a preview: the downloaded copy if it's ready (or
   * arrives within `waitMs`), otherwise the original URL to stream.
   */
  async get(url: string, waitMs: number): Promise<string> {
    const entry = this.entries.get(url);
    if (!entry) return url;
    if (entry.url) return entry.url;
    const timeout = new Promise<null>((r) => window.setTimeout(() => r(null), waitMs));
    return (await Promise.race([entry.promise, timeout])) ?? url;
  }

  /** Frees every downloaded preview. */
  clear() {
    this.entries.forEach((e) => e.url && URL.revokeObjectURL(e.url));
    this.entries.clear();
  }

  private async download(url: string, entry: Entry): Promise<string | null> {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      // Apple labels previews audio/x-m4p, which some browsers won't play.
      const blob = new Blob([await res.arrayBuffer()], { type: 'audio/mp4' });
      // Cleared while downloading: don't leak the copy.
      if (this.entries.get(url) !== entry) return null;
      entry.url = URL.createObjectURL(blob);
      return entry.url;
    } catch (e) {
      console.warn('Song preload failed, will stream instead', e);
      return null;
    }
  }
}
