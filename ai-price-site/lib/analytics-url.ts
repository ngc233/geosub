// Handle absolute URLs and relative paths without inventing a base origin.
export function stripAnalyticsUrlSuffix(value: string) {
  return value.split(/[?#]/, 1)[0];
}

// Preserve ordinary search terms such as C# when they are not links.
export function analyticsSearchTerm(value: string) {
  return /[/?]|#./.test(value) ? stripAnalyticsUrlSuffix(value) : value;
}
