export type Service = "judge" | "meet";
export type Machine = { status: string; lastStartTimestamp?: string };
export type Activity = "claim" | "touch" | "ready" | "busy" | "stopped";
export interface Driver {
  action(op: Activity): Promise<string>;
  state(): Promise<Machine>;
  power(op: "start" | "stop"): Promise<void>;
  sample(): Promise<{ at: number; idleSince: number; busy: boolean }>;
  ready(): Promise<boolean>;
  now(): number;
  delay(ms: number): Promise<void>;
}

// Only a continuous idle interval from this boot can authorize a stop.
export async function sweep(s: Service, d: Driver) {
  const vm = await d.state();
  if (vm.status !== "RUNNING") return vm.status;
  const sample = await d.sample(),
    now = d.now(),
    boot = Date.parse(vm.lastStartTimestamp || "");
  if (
    !Number.isFinite(boot) ||
    !Number.isFinite(sample.at) ||
    sample.at > now ||
    now - sample.at > 90000 ||
    !Number.isFinite(sample.idleSince) ||
    sample.idleSince < boot ||
    sample.idleSince > sample.at ||
    sample.busy !== false
  ) {
    await d.action("busy");
    return "protected";
  }
  if (sample.at - sample.idleSince < (s === "judge" ? 15 : 20) * 60000)
    return "active";
  if ((await d.action("claim")) !== "stop") return "keep";
  await d.power("stop");
  return "stopping";
}

export class StartupPending extends Error {}

export async function ensureRunning(d: Driver, budgetMs = 115000) {
  const start = d.now();
  let issued = false;
  while (d.now() - start < budgetMs) {
    const state = await d.action("touch");
    if (state === "ready") return;
    const vm = await d.state();
    if (vm.status === "TERMINATED") {
      if (state === "stopping") {
        await d.action("stopped");
        continue;
      }
      if (!issued) {
        await d.power("start");
        issued = true;
      }
    } else if (
      state !== "stopping" &&
      vm.status === "RUNNING" &&
      (await d.ready())
    ) {
      if ((await d.action("ready")) === "ready") return;
    }
    await d.delay(2500);
  }
  throw new StartupPending("Service is still starting. Please retry shortly.");
}
