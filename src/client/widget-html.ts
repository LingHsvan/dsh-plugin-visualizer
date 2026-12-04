import themeStaticRootCss from '../../assets/05-theme-static-root.css'
import rootTypographyCss from '../../assets/03-root-typography.css'
import rootVarsCss from '../../assets/01-root-vars.css'
import widgetBaseCss from '../../assets/02-widget-base.css'
import morphdomInlineCode from 'virtual:morphdom'
import type { WidgetThemeSnapshot } from './widget-theme.js'

export const MIN_WIDGET_HEIGHT = 20
export const MAX_WIDGET_HEIGHT = 2400

export const WIDGET_CSP =
  "default-src 'none'; " +
  "script-src 'unsafe-inline' 'unsafe-eval' blob: https://cdnjs.cloudflare.com https://esm.sh https://cdn.jsdelivr.net https://unpkg.com; " +
  "style-src 'unsafe-inline'; " +
  "img-src data: blob: https://cdnjs.cloudflare.com https://esm.sh https://cdn.jsdelivr.net https://unpkg.com; " +
  "font-src https://cdnjs.cloudflare.com https://esm.sh https://cdn.jsdelivr.net https://unpkg.com; " +
  "connect-src https://cdnjs.cloudflare.com https://esm.sh https://cdn.jsdelivr.net https://unpkg.com"

const HOST_MINIMAL_CSS = `
html, body {
  background: transparent;
  margin: 0;
  padding: 0;
  color: var(--color-text-primary);
  font-family: var(--font-sans);
  font-size: 13px;
  line-height: 1.6;
}
*, *::before, *::after {
  box-sizing: border-box;
}
#root {
  width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
}
h1 {
  font-size: 15px;
  font-weight: 500;
  line-height: 1.4;
  margin: 0 0 8px;
  color: var(--color-text-primary);
}
h2 {
  font-size: 14px;
  font-weight: 500;
  line-height: 1.4;
  margin: 0 0 6px;
  color: var(--color-text-primary);
}
h3 {
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  margin: 0 0 4px;
  color: var(--color-text-primary);
}
button, input, select, textarea {
  font-family: inherit;
  font-size: 13px;
  line-height: 1.4;
  color: var(--color-text-primary);
  background: var(--color-background-secondary);
  border: 0.5px solid var(--border);
  border-radius: var(--border-radius-md);
  padding: 5px 10px;
}
button {
  cursor: pointer;
  background: transparent;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}
button:hover:not(:disabled) {
  background: var(--color-background-secondary);
  border-color: var(--color-border-secondary);
}
button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible {
  outline: 1.5px solid var(--color-text-info);
  outline-offset: 1px;
}
`

function escapeHtmlAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeStyleContent(cssText: string): string {
  return cssText.replace(/<\/style/gi, '<\\/style')
}

function serializeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

/**
 * Build the sandboxed iframe `srcdoc` containing CSP, official CSS layers in strict
 * load order (`05` -> `03` -> `01` -> `02` + host minimal typography), `<div id="root"></div>`,
 * bundled `morphdom`, theme sync + fake `matchMedia`, height ResizeObserver,
 * `window.sendPrompt`, and local asset Blob URL binding.
 */
export function buildWidgetSrcdoc(options: {
  frameId: string
  initialTheme: WidgetThemeSnapshot
}): string {
  const bootstrapScript = `(function () {
  var FRAME_ID = ${serializeJsonForScript(options.frameId)};
  var INITIAL_THEME = ${serializeJsonForScript(options.initialTheme)};
  var MIN_H = ${MIN_WIDGET_HEIGHT};
  var MAX_H = ${MAX_WIDGET_HEIGHT};
  var RESIZE_THROTTLE_MS = 60;
  var GROWTH_DEBOUNCE_MS = 110;

  window.__widgetInjectedThemeVars = window.__widgetInjectedThemeVars || [];
  window.__widgetTheme = { isDark: Boolean(INITIAL_THEME && INITIAL_THEME.isDark), vars: (INITIAL_THEME && INITIAL_THEME.vars) || {} };

  var originalMatchMedia = typeof window.matchMedia === 'function' ? window.matchMedia.bind(window) : null;
  var schemeMediaQueries = new Set();

  function matchesColorSchemeQuery(query, isDark) {
    var q = String(query || '').toLowerCase();
    if (q.indexOf('prefers-color-scheme: light') !== -1 || q.indexOf('prefers-color-scheme:light') !== -1) {
      return !isDark;
    }
    return Boolean(isDark);
  }

  window.matchMedia = function (query) {
    var q = String(query || '');
    if (q.toLowerCase().indexOf('prefers-color-scheme') === -1) {
      return originalMatchMedia ? originalMatchMedia(q) : {
        matches: false,
        media: q,
        onchange: null,
        addListener: function () {},
        removeListener: function () {},
        addEventListener: function () {},
        removeEventListener: function () {},
        dispatchEvent: function () { return false; }
      };
    }

    var listeners = new Set();
    var onchangeFn = null;
    var mql = {
      media: q,
      get matches() {
        return matchesColorSchemeQuery(q, Boolean(window.__widgetTheme && window.__widgetTheme.isDark));
      },
      get onchange() {
        return onchangeFn;
      },
      set onchange(fn) {
        onchangeFn = typeof fn === 'function' ? fn : null;
      },
      addEventListener: function (type, fn) {
        if (type === 'change' && fn) listeners.add(fn);
      },
      removeEventListener: function (type, fn) {
        if (type === 'change') listeners.delete(fn);
      },
      addListener: function (fn) {
        if (fn) listeners.add(fn);
      },
      removeListener: function (fn) {
        listeners.delete(fn);
      },
      dispatchEvent: function (ev) {
        if (typeof onchangeFn === 'function') {
          try { onchangeFn.call(mql, ev); } catch (e) {}
        }
        listeners.forEach(function (listener) {
          try {
            if (typeof listener === 'function') listener.call(mql, ev);
            else if (listener && typeof listener.handleEvent === 'function') listener.handleEvent(ev);
          } catch (e) {}
        });
        return true;
      }
    };
    schemeMediaQueries.add(mql);
    return mql;
  };

  function notifyColorSchemeQueries() {
    schemeMediaQueries.forEach(function (mql) {
      var eventObj;
      try {
        eventObj = typeof MediaQueryListEvent === 'function'
          ? new MediaQueryListEvent('change', { matches: mql.matches, media: mql.media })
          : { type: 'change', matches: mql.matches, media: mql.media, target: mql, currentTarget: mql };
      } catch (e) {
        eventObj = { type: 'change', matches: mql.matches, media: mql.media, target: mql, currentTarget: mql };
      }
      mql.dispatchEvent(eventObj);
    });
  }

  function applyWidgetTheme(data) {
    var nextDark = Boolean(data && data.isDark);
    var prevDark = Boolean(window.__widgetTheme && window.__widgetTheme.isDark);
    var vars = (data && data.vars && typeof data.vars === 'object') ? data.vars : {};
    var rootEl = document.documentElement;
    var rootStyle = rootEl.style;

    var prevKeys = Array.isArray(window.__widgetInjectedThemeVars) ? window.__widgetInjectedThemeVars : [];
    for (var i = 0; i < prevKeys.length; i++) {
      rootStyle.removeProperty(prevKeys[i]);
    }

    var nextKeys = [];
    var keys = Object.keys(vars);
    for (var j = 0; j < keys.length; j++) {
      var key = keys[j];
      var val = vars[key];
      if (typeof val === 'string' && val.length > 0) {
        rootStyle.setProperty(key, val);
        nextKeys.push(key);
      }
    }
    window.__widgetInjectedThemeVars = nextKeys;

    rootEl.setAttribute('data-widget-theme', nextDark ? 'dark' : 'light');
    rootStyle.colorScheme = nextDark ? 'dark' : 'light';
    rootEl.classList.toggle('dark', nextDark);
    if (document.body) {
      document.body.classList.toggle('dark', nextDark);
    }

    window.__widgetTheme = { isDark: nextDark, vars: vars };
    if (prevDark !== nextDark) {
      notifyColorSchemeQueries();
    }
    try {
      window.dispatchEvent(new CustomEvent('widget:themechange', { detail: window.__widgetTheme }));
    } catch (e) {}
  }

  applyWidgetTheme(INITIAL_THEME);

  window.sendPrompt = function (prompt) {
    if (typeof prompt !== 'string') return;
    var trimmed = prompt.trim();
    if (!trimmed) return;
    window.parent.postMessage({ type: 'widget:sendPrompt', frameId: FRAME_ID, prompt: trimmed }, '*');
  };

  var rootNode = document.getElementById('root');
  var blobUrls = new Map();
  var activeRenderGen = 0;

  function revokeAllBlobUrls() {
    blobUrls.forEach(function (url) {
      try { URL.revokeObjectURL(url); } catch (e) {}
    });
    blobUrls.clear();
  }

  function applyAssetToDom(rawPath, objectUrl) {
    if (!rootNode) return;
    var imgs = rootNode.querySelectorAll('img');
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      if (img.getAttribute('data-widget-raw-src') === rawPath || img.getAttribute('src') === rawPath) {
        img.setAttribute('data-widget-raw-src', rawPath);
        img.addEventListener('load', function () { scheduleResize(true); }, { once: true });
        img.setAttribute('src', objectUrl);
      }
    }
    var svgImages = rootNode.querySelectorAll('image');
    for (var j = 0; j < svgImages.length; j++) {
      var svgImg = svgImages[j];
      var matchRaw = svgImg.getAttribute('data-widget-raw-href') === rawPath
        || svgImg.getAttribute('href') === rawPath
        || svgImg.getAttribute('xlink:href') === rawPath;
      if (matchRaw) {
        svgImg.setAttribute('data-widget-raw-href', rawPath);
        svgImg.setAttribute('href', objectUrl);
        if (svgImg.hasAttribute('xlink:href')) {
          svgImg.setAttribute('xlink:href', objectUrl);
        }
      }
    }
  }

  var lastSentHeight = 0;
  var lastResizeSentAt = 0;
  var resizeTimer = 0;

  function computeWidgetHeight() {
    if (!rootNode) return MIN_H;
    var rectH = rootNode.getBoundingClientRect().height;
    var ceilH = Math.ceil(rectH);
    if (!Number.isFinite(ceilH) || ceilH < MIN_H) return MIN_H;
    if (ceilH > MAX_H) return MAX_H;
    return ceilH;
  }

  function flushResize() {
    resizeTimer = 0;
    var nextHeight = computeWidgetHeight();
    if (nextHeight === lastSentHeight) return;
    lastSentHeight = nextHeight;
    lastResizeSentAt = Date.now();
    window.parent.postMessage({ type: 'widget:resize', frameId: FRAME_ID, height: nextHeight }, '*');
  }

  function scheduleResize(immediate) {
    var nextHeight = computeWidgetHeight();
    if (nextHeight === lastSentHeight && resizeTimer === 0) return;

    if (resizeTimer !== 0) {
      clearTimeout(resizeTimer);
      resizeTimer = 0;
    }

    var now = Date.now();
    var elapsed = now - lastResizeSentAt;
    if (immediate && elapsed >= RESIZE_THROTTLE_MS) {
      flushResize();
      return;
    }

    var delay = RESIZE_THROTTLE_MS;
    if (nextHeight > lastSentHeight && elapsed < GROWTH_DEBOUNCE_MS) {
      delay = GROWTH_DEBOUNCE_MS;
    } else if (elapsed < RESIZE_THROTTLE_MS) {
      delay = RESIZE_THROTTLE_MS - elapsed;
    }
    resizeTimer = setTimeout(flushResize, delay);
  }

  if (rootNode && typeof ResizeObserver === 'function') {
    var ro = new ResizeObserver(function () {
      scheduleResize(false);
    });
    ro.observe(rootNode);
  }

  function loadExternalScript(desc) {
    return new Promise(function (resolve) {
      var el = document.createElement('script');
      el.async = false;
      var attrs = desc.attrs || {};
      var keys = Object.keys(attrs);
      for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        var val = attrs[key];
        if (val === '') {
          el.setAttribute(key, '');
        } else {
          el.setAttribute(key, val);
        }
      }
      el.onload = function () { resolve(); };
      el.onerror = function (err) {
        console.error('[dsh-plugin-visualizer] Failed to load external script:', desc.src, err);
        resolve();
      };
      el.src = desc.src;
      (document.body || document.documentElement).appendChild(el);
    });
  }

  function runInlineScript(desc) {
    return new Promise(function (resolve) {
      var el = document.createElement('script');
      if (desc.isModule) {
        // Per HTML spec a dynamically inserted inline <script type="module"> (no src)
        // never fires a load event, which would hang the execution chain forever.
        // Materialize the module as a Blob URL module script so load fires normally.
        var blobUrl = URL.createObjectURL(new Blob([desc.code], { type: 'text/javascript' }));
        var settled = false;
        var finish = function () {
          if (settled) return;
          settled = true;
          try { URL.revokeObjectURL(blobUrl); } catch (e) {}
          resolve();
        };
        el.type = 'module';
        el.src = blobUrl;
        el.onload = function () { finish(); };
        el.onerror = function (err) {
          console.error('[dsh-plugin-visualizer] Failed module script:', err);
          finish();
        };
        (document.body || document.documentElement).appendChild(el);
        return;
      }
      el.textContent = desc.code;
      (document.body || document.documentElement).appendChild(el);
      resolve();
    });
  }

  async function executeWidgetScripts(externalScripts, inlineScripts, generation) {
    for (var i = 0; i < externalScripts.length; i++) {
      if (generation !== activeRenderGen) return;
      await loadExternalScript(externalScripts[i]);
    }
    for (var j = 0; j < inlineScripts.length; j++) {
      if (generation !== activeRenderGen) return;
      await runInlineScript(inlineScripts[j]);
    }
    if (generation === activeRenderGen) {
      scheduleResize(true);
    }
  }

  window.addEventListener('message', function (event) {
    if (event.source !== window.parent) return;
    var msg = event.data;
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'widget:theme') {
      if (msg.frameId && msg.frameId !== FRAME_ID) return;
      applyWidgetTheme(msg);
      scheduleResize(false);
      return;
    }

    if (msg.frameId !== FRAME_ID) return;

    if (msg.type === 'widget:ping') {
      window.parent.postMessage({ type: 'widget:ready', frameId: FRAME_ID }, '*');
      return;
    }

    if (msg.type === 'widget:render') {
      if (!rootNode) return;
      if (msg.mode === 'stream') {
        var nextContainer = document.createElement('div');
        nextContainer.id = 'root';
        nextContainer.innerHTML = typeof msg.markup === 'string' ? msg.markup : '';
        if (typeof window.__widgetMorphdom === 'function') {
          window.__widgetMorphdom(rootNode, nextContainer);
        } else {
          rootNode.innerHTML = nextContainer.innerHTML;
        }
        scheduleResize(false);
        return;
      }

      if (msg.mode === 'final') {
        activeRenderGen += 1;
        var currentGen = activeRenderGen;
        revokeAllBlobUrls();
        rootNode.innerHTML = typeof msg.markup === 'string' ? msg.markup : '';
        scheduleResize(true);
        var ext = Array.isArray(msg.externalScripts) ? msg.externalScripts : [];
        var inl = Array.isArray(msg.inlineScripts) ? msg.inlineScripts : [];
        if (ext.length > 0 || inl.length > 0) {
          void executeWidgetScripts(ext, inl, currentGen);
        }
      }
      return;
    }

    if (msg.type === 'widget:asset-blob') {
      if (typeof msg.rawPath !== 'string') return;
      var blob = msg.blob instanceof Blob
        ? msg.blob
        : new Blob([msg.buffer], { type: msg.mimeType || 'application/octet-stream' });
      var prevUrl = blobUrls.get(msg.rawPath);
      if (prevUrl) {
        try { URL.revokeObjectURL(prevUrl); } catch (e) {}
      }
      var nextUrl = URL.createObjectURL(blob);
      blobUrls.set(msg.rawPath, nextUrl);
      applyAssetToDom(msg.rawPath, nextUrl);
      scheduleResize(false);
      return;
    }

    if (msg.type === 'widget:revoke-assets') {
      revokeAllBlobUrls();
    }
  });

  window.addEventListener('pagehide', revokeAllBlobUrls);
  window.addEventListener('beforeunload', revokeAllBlobUrls);

  window.parent.postMessage({ type: 'widget:ready', frameId: FRAME_ID }, '*');
})();`

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta http-equiv="Content-Security-Policy" content="${escapeHtmlAttr(WIDGET_CSP)}" />
<style>${escapeStyleContent(themeStaticRootCss)}</style>
<style>${escapeStyleContent(rootTypographyCss)}</style>
<style>${escapeStyleContent(rootVarsCss)}</style>
<style>${escapeStyleContent(widgetBaseCss)}</style>
<style>${escapeStyleContent(HOST_MINIMAL_CSS)}</style>
<script>${morphdomInlineCode}</script>
</head>
<body>
<div id="root"></div>
<script>${bootstrapScript}</script>
</body>
</html>`
}
