// Only server-verified connections can grant the extended allowances.
export const includedMinutes = 5;
export const personalLiveMinutes = 30;
export const personalPracticeMinutes = 60;

export function liveMinutes(
  requested: number | null,
  personal: boolean,
  exempt: boolean,
) {
  const cap = personal ? personalLiveMinutes : includedMinutes;
  return Math.max(
    1,
    exempt ? (requested ?? 60) : Math.min(requested ?? cap, cap),
  );
}

export function practiceMinutes(personal: boolean) {
  return personal ? personalPracticeMinutes : includedMinutes;
}

export function practiceRemaining(
  createdAt: string | Date,
  minutes: number,
  now = Date.now(),
) {
  const cap = [15, 30, personalPracticeMinutes].includes(minutes)
    ? minutes
    : includedMinutes;
  return Math.floor(
    (new Date(createdAt).getTime() + cap * 60000 - now + 999) / 1000,
  );
}
