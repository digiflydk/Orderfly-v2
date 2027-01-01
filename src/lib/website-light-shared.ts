// Helpers shared by the light design modules (website-light-design.ts and its page groups). It imports
// nothing, so the group modules can use it without importing website-light-design.ts back.
export const ORIGIN = 'https://www.esmeraldapizza.dk';
export const sourceChanged = (what: string): never => { throw new Error(`Light design source changed: ${what}`); };
/** The complete element starting at `start`, which must open a <div>. */
export function divAt(html: string, start: number) {
  const tag = /<\/?div\b[^>]*>/g;
  tag.lastIndex = start;
  let depth = 0;
  for (let m = tag.exec(html); m; m = tag.exec(html)) {
    depth += m[0][1] === '/' ? -1 : 1;
    if (depth === 0) return html.slice(start, tag.lastIndex);
  }
  return sourceChanged('unbalanced <div>');
}
export const backLink = (href: string, label: string) =>
  `<a class="lh-back" href="${href}"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>${label}</a>`;

/** A page without a pinned page of its own (OFFER_PAGES in website-light-offers.ts). */
export type Offer = { title: string; description: string; image: string; name: string; faq: [string, string][]; main: string };

/** Structured data for a page below the homepage: its place on the site (after the homepage) and its questions and answers. */
export const pageData = (trail: readonly (readonly [name: string, path: string])[], faq: readonly (readonly [string, string])[] = [], home = 'Forside') => {
  const plain = (text: string) => text.replace(/&amp;/g, '&');
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'BreadcrumbList', itemListElement: [[home, '/'], ...trail].map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name: plain(name), item: ORIGIN + path })) },
    ...faq.length ? [{ '@type': 'FAQPage', mainEntity: faq.map(([name, text]) => ({ '@type': 'Question', name: plain(name), acceptedAnswer: { '@type': 'Answer', text } })) }] : []] })}</script>`;
};

export const faqSection = (faq: readonly (readonly [string, string])[], title = 'Spørgsmål og svar') => `<section class="lh-page lh-info" aria-labelledby="lh-faq-h">
<h2 id="lh-faq-h" class="lh-serif lh-h2">${title}</h2>
<div class="lh-faq">${faq.map(([q, a]) => `
<details class="lh-faq__item"><summary><h3>${q}</h3></summary><div class="lh-faq__a"><p>${a}</p></div></details>`).join('')}
</div></section>`;
export const details = (rows: [string, string][]) => `<dl class="lh-details">${rows.map(([label, value]) => `<div><dt class="lh-kicker">${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
export const visit = (title: string, text: string, actions: string) => `<section class="lh-sand lh-section" aria-labelledby="lh-book-h"><div class="lh-wrap lh-split">
<div class="lh-split__text"><h2 id="lh-book-h" class="lh-serif lh-h2">${title}</h2><p class="lh-muted">${text}</p>
<div class="lh-actions">${actions}</div></div>`;
