export function cleanInfiniteTag(raw?: string | null) {
  return (raw ?? '').trim().replace(/^\$/, '');
}

export function validInfiniteTag(raw?: string | null) {
  if (!raw?.trim()) return true;
  return !/^inchk_/i.test(cleanInfiniteTag(raw)) && /^[a-zA-Z0-9_-]{1,100}$/.test(cleanInfiniteTag(raw));
}

export function matchesEmployee(name: string, typed: string) {
  return !!name.trim() && name.trim() === typed.trim();
}
