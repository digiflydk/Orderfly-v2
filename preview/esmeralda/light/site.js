// Light Esmeralda design (src/lib/website-light-design.ts): mobile menu and the review cards.
// Reviews come from the same approved, five-star list the old homepage rotation used.
(function () {
  'use strict';
  var button = document.querySelector('[data-lh-menu-button]'), menu = document.getElementById('lh-menu');
  if (button && menu) button.addEventListener('click', function () {
    var open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    menu.classList.toggle('is-open', open);
  });

  var list = document.querySelector('[data-lh-reviews]');
  if (!list) return;
  var limit = Number(list.getAttribute('data-lh-reviews')) || 0;
  var section = document.querySelector('[data-lh-review-section]');
  var more = document.querySelector('[data-lh-more]');
  var status = document.querySelector('[data-lh-status]');
  var months = ['jan.', 'feb.', 'mar.', 'apr.', 'maj', 'jun.', 'jul.', 'aug.', 'sep.', 'okt.', 'nov.', 'dec.'];
  var PAGE = 10, shown = 0, reviews = [];

  function node(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function date(r) {
    var d = new Date(r.receivedAt);
    if (isNaN(d)) return '';
    return (r.dateApproximate ? '' : d.getDate() + '. ') + months[d.getMonth()] + ' ' + d.getFullYear();
  }
  function card(r) {
    var article = node('article', 'lh-review');
    var stars = node('p', 'lh-stars', '★★★★★');
    stars.setAttribute('aria-label', '5 ud af 5 stjerner');
    article.append(stars);
    if (r.comment) article.append(node('p', 'lh-quote', '“' + r.comment.trim() + '”'));
    var meta = node('p', 'lh-review__meta'), who = node('span');
    who.append(node('b', '', r.displayName));
    var when = date(r);
    who.append(document.createTextNode((when ? ' · ' + when : '') + ' · ' + (r.source === 'google' ? 'Google' : 'Esmeralda')));
    meta.append(who);
    if (r.source === 'google' && /^https:\/\/www\.google\.com\/maps\//.test(r.reviewUrl || '')) {
      var link = node('a', '', 'Se på Google');
      link.href = r.reviewUrl; link.target = '_blank'; link.rel = 'noopener noreferrer';
      meta.append(link);
    }
    article.append(meta);
    return article;
  }
  function render() {
    var next = reviews.slice(shown, limit ? limit : shown + PAGE);
    next.forEach(function (r) { list.append(card(r)); });
    shown += next.length;
    if (more) more.hidden = limit > 0 || shown >= reviews.length;
  }
  function fail(text) {
    if (section) { section.hidden = true; return; }
    if (status) { status.textContent = text; status.hidden = false; }
  }
  if (more) more.addEventListener('click', render);
  fetch('/_reviews/customer-reviews.json', {credentials: 'omit', cache: 'no-store'})
    .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then(function (data) {
      reviews = (data.reviews || []).filter(function (r) {
        return r && r.rating === 5 && typeof r.displayName === 'string' && typeof r.receivedAt === 'string' && (r.comment == null || typeof r.comment === 'string');
      });
      // Newest first; the homepage shows the newest reviews that have words in them first.
      reviews.sort(function (a, b) {
        return (limit ? (b.comment ? 1 : 0) - (a.comment ? 1 : 0) : 0) || Date.parse(b.receivedAt) - Date.parse(a.receivedAt);
      });
      if (!reviews.length) return fail('Der er endnu ingen anmeldelser.');
      render();
      if (section) section.hidden = false;
    })
    .catch(function () { fail('Anmeldelserne kunne ikke hentes lige nu. Prøv igen senere.'); });
})();
