/** Only for fields opened by an explicit edit action. Leave focus alone if the user moved on. */
export function focusEditField(field: HTMLInputElement | HTMLTextAreaElement | null) {
  if (!field || document.activeElement !== document.body || !field.isConnected) return;
  field.focus({ preventScroll: true });
}
