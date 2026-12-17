// Helpers shared by the light design modules (website-light-design.ts and its page groups). It imports
// nothing, so the group modules can use it without importing website-light-design.ts back.
export const sourceChanged = (what: string): never => { throw new Error(`Light design source changed: ${what}`); };
export const backLink = (href: string, label: string) =>
  `<a class="lh-back" href="${href}"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>${label}</a>`;
