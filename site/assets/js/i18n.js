/**
 * Lazy i18n: English lives in the HTML (works with JS off).
 * Other locales load a JSON dictionary on first use — click, ?lang=,
 * or a stored preference. Switching back to English restores the snapshot.
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'controlroom-lang';
  var DEFAULT = 'en';
  var SUPPORTED = { en: true, th: true };
  var ALLOWED_HTML = { B: 1, EM: 1, BR: 1, S: 1, STRONG: 1 };
  var ALLOWED_ATTR = { 'aria-label': 1, content: 1, title: 1 };
  var FETCH_MS = 5000;

  var cache = {};
  var originals = { text: {}, html: {}, attr: {} };
  var current = DEFAULT;
  var snapped = false;
  var inflight = null;
  var ticket = 0;

  function readStored() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (err) { return null; }
  }

  function writeStored(lang) {
    try { localStorage.setItem(STORAGE_KEY, lang); } catch (err) { /* private mode */ }
  }

  function normalize(lang) {
    return String(lang || '').toLowerCase();
  }

  function lookup(dict, path) {
    if (!dict) return undefined;
    var cur = dict;
    var parts = path.split('.');
    for (var i = 0; i < parts.length; i++) {
      if (cur == null || typeof cur !== 'object') return undefined;
      cur = cur[parts[i]];
    }
    return typeof cur === 'string' ? cur : undefined;
  }

  function sanitize(root) {
    Array.prototype.slice.call(root.childNodes).forEach(function (node) {
      if (node.nodeType === 1) {
        sanitize(node);
        if (!ALLOWED_HTML[node.tagName]) {
          while (node.firstChild) root.insertBefore(node.firstChild, node);
          root.removeChild(node);
          return;
        }
        while (node.attributes.length) node.removeAttribute(node.attributes[0].name);
      } else if (node.nodeType !== 3) {
        root.removeChild(node);
      }
    });
  }

  function setHtml(el, html) {
    var tmp = document.createElement('div');
    tmp.innerHTML = html;
    sanitize(tmp);
    el.textContent = '';
    while (tmp.firstChild) el.appendChild(tmp.firstChild);
  }

  function parseAttrSpec(spec) {
    return spec.split(';').map(function (part) {
      var idx = part.indexOf(':');
      if (idx < 1) return null;
      return { attr: part.slice(0, idx).trim(), key: part.slice(idx + 1).trim() };
    }).filter(function (pair) {
      return pair && ALLOWED_ATTR[pair.attr];
    });
  }

  function each(attr, fn) {
    document.querySelectorAll('[' + attr + ']').forEach(function (el) {
      fn(el, el.getAttribute(attr));
    });
  }

  function snapshot() {
    if (snapped) return;
    snapped = true;
    each('data-i18n', function (el, key) {
      if (originals.text[key] == null) originals.text[key] = el.textContent;
    });
    each('data-i18n-html', function (el, key) {
      if (originals.html[key] == null) originals.html[key] = el.innerHTML;
    });
    document.querySelectorAll('[data-i18n-attr]').forEach(function (el) {
      parseAttrSpec(el.getAttribute('data-i18n-attr')).forEach(function (pair) {
        if (originals.attr[pair.key] == null) originals.attr[pair.key] = el.getAttribute(pair.attr);
      });
    });
  }

  function valueFor(lang, dict, bucket, key) {
    if (lang === DEFAULT) return originals[bucket][key];
    return lookup(dict, key);
  }

  function announce(lang) {
    var status = document.getElementById('lang-status');
    if (!status) return;
    status.textContent = lang === 'th' ? 'ภาษา: ไทย' : 'Language: English';
  }

  function apply(lang, dict) {
    snapshot();
    current = lang;
    document.documentElement.setAttribute('lang', lang);

    var ogLocale = document.querySelector('meta[property="og:locale"]');
    if (ogLocale) ogLocale.setAttribute('content', lang === 'th' ? 'th_TH' : 'en_US');
    var ogAlt = document.querySelector('meta[property="og:locale:alternate"]');
    if (ogAlt) ogAlt.setAttribute('content', lang === 'th' ? 'en_US' : 'th_TH');

    each('data-i18n', function (el, key) {
      var val = valueFor(lang, dict, 'text', key);
      if (typeof val === 'string') el.textContent = val;
    });

    each('data-i18n-html', function (el, key) {
      var val = valueFor(lang, dict, 'html', key);
      if (typeof val === 'string') setHtml(el, val);
    });

    document.querySelectorAll('[data-i18n-attr]').forEach(function (el) {
      parseAttrSpec(el.getAttribute('data-i18n-attr')).forEach(function (pair) {
        var val = valueFor(lang, dict, 'attr', pair.key);
        if (typeof val === 'string') el.setAttribute(pair.attr, val);
      });
    });

    document.querySelectorAll('.lang-btn').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.getAttribute('data-lang') === lang));
    });

    var group = document.querySelector('.lang-switch');
    if (group) group.removeAttribute('title');

    announce(lang);
    document.dispatchEvent(new CustomEvent('cr:lang', { detail: { lang: lang } }));
  }

  function persist(lang) {
    writeStored(lang);
    try {
      var url = new URL(window.location.href);
      if (lang === DEFAULT) url.searchParams.delete('lang');
      else url.searchParams.set('lang', lang);
      history.replaceState(null, '', url);
    } catch (err) { /* file: or opaque origin */ }
  }

  function setBusy(on) {
    var group = document.querySelector('.lang-switch');
    if (group) group.setAttribute('aria-busy', String(on));
    document.querySelectorAll('.lang-btn').forEach(function (btn) {
      btn.disabled = on;
    });
  }

  function load(lang) {
    if (cache[lang]) return Promise.resolve(cache[lang]);
    if (inflight && inflight.lang === lang) return inflight.promise;
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctrl ? window.setTimeout(function () { ctrl.abort(); }, FETCH_MS) : null;
    var opts = { credentials: 'same-origin' };
    if (ctrl) opts.signal = ctrl.signal;
    var promise = fetch('/assets/i18n/' + encodeURIComponent(lang) + '.json', opts)
      .then(function (res) {
        if (!res.ok) throw new Error('i18n ' + lang + ' ' + res.status);
        return res.json();
      })
      .then(function (dict) {
        cache[lang] = dict;
        return dict;
      })
      .finally(function () {
        if (timer) window.clearTimeout(timer);
        if (inflight && inflight.lang === lang) inflight = null;
      });
    inflight = { lang: lang, promise: promise };
    return promise;
  }

  function setLang(lang) {
    lang = normalize(lang);
    var my = ++ticket;
    if (!SUPPORTED[lang]) return Promise.resolve();
    if (lang === current) {
      persist(lang);
      return Promise.resolve();
    }
    if (lang === DEFAULT) {
      apply(DEFAULT, null);
      persist(lang);
      return Promise.resolve();
    }
    setBusy(true);
    return load(lang).then(function (dict) {
      if (my !== ticket) return;
      apply(lang, dict);
      persist(lang);
    }).catch(function (err) {
      if (my !== ticket) return;
      console.warn('language pack failed to load', err);
      var group = document.querySelector('.lang-switch');
      if (group) group.setAttribute('title', 'Could not load language pack');
    }).finally(function () {
      if (my === ticket) setBusy(false);
    });
  }

  function requested() {
    var fromUrl = '';
    try {
      fromUrl = normalize(new URL(window.location.href).searchParams.get('lang'));
    } catch (err) { /* ignore */ }
    if (SUPPORTED[fromUrl]) return { lang: fromUrl, fromUrl: true };
    var stored = normalize(readStored());
    if (SUPPORTED[stored]) return { lang: stored, fromUrl: false };
    return { lang: DEFAULT, fromUrl: false };
  }

  document.querySelectorAll('.lang-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      setLang(btn.getAttribute('data-lang'));
    });
  });

  var initial = requested();
  if (initial.lang !== DEFAULT) setLang(initial.lang);
  else if (initial.fromUrl) persist(DEFAULT);

  window.CRI18n = {
    t: function (key, fallback) {
      if (current === DEFAULT) {
        var orig = originals.text[key] || originals.html[key] || originals.attr[key];
        if (typeof orig === 'string') return orig;
        return fallback;
      }
      var val = lookup(cache[current], key);
      return typeof val === 'string' ? val : (fallback || '');
    },
    lang: function () { return current; },
    set: setLang
  };
})();
