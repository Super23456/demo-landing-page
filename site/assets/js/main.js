/**
 * Deployment Control Room — landing page behaviour.
 * No dependencies, no tracking. Every feature degrades to static HTML.
 */
(function () {
  'use strict';

  var THEME_KEY = 'controlroom-theme';
  var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* --- Theme toggle ------------------------------------------------------ */

  function readStoredTheme() {
    try {
      return localStorage.getItem(THEME_KEY);
    } catch (err) {
      return null; // private mode / blocked storage — fall back to the default theme
    }
  }

  function storeTheme(theme) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (err) {
      /* storage unavailable: the toggle still works for this page view */
    }
  }

  function initTheme() {
    var toggle = document.getElementById('theme-toggle');
    var stored = readStoredTheme();

    if (stored === 'light' || stored === 'dark') {
      document.documentElement.setAttribute('data-theme', stored);
    }
    syncToggleLabel(toggle);

    if (!toggle) return;
    toggle.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      storeTheme(next);
      syncToggleLabel(toggle);
    });
  }

  function t(key, fallback) {
    return (window.CRI18n && window.CRI18n.t(key, fallback)) || fallback;
  }

  function syncToggleLabel(toggle) {
    if (!toggle) return;
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';
    toggle.textContent = isLight ? '☀' : '☾';
    toggle.setAttribute(
      'aria-label',
      t(isLight ? 'a11y.themeToDark' : 'a11y.themeToLight', isLight ? 'Switch to dark theme' : 'Switch to light theme')
    );
    toggle.setAttribute('title', t('a11y.themeTitle', 'Switch theme'));
  }

  /* --- Mobile navigation -------------------------------------------------- */

  function initNav() {
    var nav = document.getElementById('nav');
    var toggle = document.getElementById('nav-toggle');
    if (!nav || !toggle) return;

    function setOpen(open) {
      nav.setAttribute('data-open', String(open));
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? '×' : '≡';
    }

    toggle.addEventListener('click', function () {
      setOpen(nav.getAttribute('data-open') !== 'true');
    });

    nav.addEventListener('click', function (event) {
      if (event.target.tagName === 'A') setOpen(false);
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') setOpen(false);
    });
  }

  /* --- Scroll reveal + section spy ---------------------------------------- */

  function initReveal() {
    var targets = document.querySelectorAll('.reveal');

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      targets.forEach(function (el) { el.classList.add('is-in'); });
      fillBars();
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
        if (entry.target.classList.contains('dora')) fillBars();
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.12 });

    targets.forEach(function (el) { observer.observe(el); });
  }

  function fillBars() {
    document.querySelectorAll('.bar > i').forEach(function (bar) {
      bar.style.width = bar.getAttribute('data-fill') || '0';
    });
  }

  function initSpy() {
    var links = Array.prototype.slice.call(document.querySelectorAll('.nav a[href^="#"]'));
    var sections = links
      .map(function (link) { return document.querySelector(link.getAttribute('href')); })
      .filter(Boolean);

    if (!sections.length || !('IntersectionObserver' in window)) return;

    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        links.forEach(function (link) {
          var active = link.getAttribute('href') === '#' + entry.target.id;
          link.setAttribute('aria-current', String(active));
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });

    sections.forEach(function (section) { spy.observe(section); });
  }

  /* --- Quickstart tabs + copy --------------------------------------------- */

  function initTabs() {
    var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));
    if (!tabs.length) return;

    function select(tab) {
      tabs.forEach(function (other) {
        var isTarget = other === tab;
        other.setAttribute('aria-selected', String(isTarget));
        var pane = document.getElementById(other.getAttribute('aria-controls'));
        if (pane) pane.hidden = !isTarget;
      });
    }

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () { select(tab); });
    });
  }

  function activePane() {
    var selected = document.querySelector('.tab[aria-selected="true"]');
    return selected ? document.getElementById(selected.getAttribute('aria-controls')) : null;
  }

  function initCopy() {
    var button = document.getElementById('copy-btn');
    if (!button) return;

    button.addEventListener('click', function () {
      var pane = activePane();
      if (!pane) return;

      var commands = Array.prototype.slice
        .call(pane.querySelectorAll('code:not(.out)'))
        .map(function (node) { return node.textContent.trim(); })
        .join('\n');

      copyText(commands).then(function () {
        flash(button, t('quickstart.copied', 'copied'), true);
      }).catch(function () {
        flash(button, t('quickstart.copyFailed', 'copy failed'), false);
      });
    });
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    // Fallback for plain-HTTP origins, where the async clipboard API is unavailable.
    return new Promise(function (resolve, reject) {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (err) {
        ok = false;
      }
      document.body.removeChild(area);
      if (ok) resolve(); else reject(new Error('copy command rejected'));
    });
  }

  function flash(button, label, success) {
    button.textContent = label;
    button.setAttribute('data-copied', String(success));
    window.setTimeout(function () {
      button.textContent = t('quickstart.copy', 'copy');
      button.setAttribute('data-copied', 'false');
    }, 1800);
  }

  /* --- Boot ---------------------------------------------------------------- */

  initTheme();
  initNav();
  initReveal();
  initSpy();
  initTabs();
  initCopy();
  document.addEventListener('cr:lang', function () {
    syncToggleLabel(document.getElementById('theme-toggle'));
  });
})();
