// Light Esmeralda design (src/lib/website-light-design.ts): mobile menu and the rotating review cards.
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
  var section = document.querySelector('[data-lh-review-section]');
  if (!list || !section) return;
  var limit = Number(list.getAttribute('data-lh-reviews'));
  var months = ['jan.', 'feb.', 'mar.', 'apr.', 'maj', 'jun.', 'jul.', 'aug.', 'sep.', 'okt.', 'nov.', 'dec.'];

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
  // Moves one card on every few seconds and starts over after the last one. It waits while the
  // pointer or focus is on the cards or the tab is hidden, has a pause button, and does not move
  // on its own for visitors who prefer reduced motion.
  function rotate() {
    var pause = section.querySelector('[data-lh-pause]');
    if (!pause || list.scrollWidth <= list.clientWidth + 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var stopped = false, held = false;
    pause.hidden = false;
    pause.addEventListener('click', function () {
      stopped = !stopped;
      pause.textContent = stopped ? 'Afspil' : 'Pause';
    });
    ['pointerenter', 'focusin'].forEach(function (e) { list.addEventListener(e, function () { held = true; }); });
    ['pointerleave', 'focusout'].forEach(function (e) { list.addEventListener(e, function () { held = false; }); });
    setInterval(function () {
      if (stopped || held || document.hidden) return;
      var step = list.firstElementChild.getBoundingClientRect().width + parseFloat(getComputedStyle(list).columnGap || '0');
      var end = list.scrollLeft + list.clientWidth >= list.scrollWidth - 2;
      list.scrollTo({left: end ? 0 : list.scrollLeft + step, behavior: 'smooth'});
    }, 5000);
  }
  fetch('/_reviews/customer-reviews.json', {credentials: 'omit', cache: 'no-store'})
    .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then(function (data) {
      var reviews = (data.reviews || []).filter(function (r) {
        return r && r.rating === 5 && typeof r.displayName === 'string' && typeof r.receivedAt === 'string' && (r.comment == null || typeof r.comment === 'string');
      });
      // The newest reviews that have words in them come first.
      reviews.sort(function (a, b) {
        return (b.comment ? 1 : 0) - (a.comment ? 1 : 0) || Date.parse(b.receivedAt) - Date.parse(a.receivedAt);
      });
      if (!reviews.length) return;
      reviews.slice(0, limit).forEach(function (r) { list.append(card(r)); });
      section.hidden = false;
      rotate();
    })
    .catch(function () { /* the section stays hidden */ });
})();
