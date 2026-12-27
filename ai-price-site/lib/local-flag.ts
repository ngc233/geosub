export function localFlag(code: string) {
  return /^[a-z]{2}$/i.test(code) ? `/flags/${code.toLowerCase()}.svg` : null;
}
