/** Per-process cooldowns. Use separate instances for separate credentials. */
export class ModelCooldowns {
  private until = new Map<string, number>();

  available(model: string) {
    return (this.until.get(model) ?? 0) <= Date.now();
  }

  record(model: string, error: unknown) {
    const e = error as {status?: number; headers?: Headers; name?: string} | null;
    if (e?.status !== 429 && !(e?.status && e.status >= 500) &&
        e?.name !== "TimeoutError" && e?.name !== "TypeError") return false;
    const raw = e.headers?.get?.("retry-after");
    const ms = raw && /^\d+$/.test(raw) ? Number(raw) * 1000 : Date.parse(raw ?? "") - Date.now();
    const delay = ms > 0 ? ms : e.status === 429 ? 60000 : 5000;
    this.until.set(model, Math.max(this.until.get(model) ?? 0, Date.now() + delay));
    return true;
  }
}
