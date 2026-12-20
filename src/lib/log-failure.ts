/** For a `.catch()` of what a page can do without: null in its place, and the reason in the log. */
export const logFailure = (action: string) => (error: unknown) => {
  console.error(`Could not ${action}:`, error);
  return null;
};
