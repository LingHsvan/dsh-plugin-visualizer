export const VISUALIZER_STYLE_TEXT = `
.dsh-visualizer-guide-tags {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  margin-left: 6px;
}

.dsh-visualizer-guide-tag {
  display: inline-flex;
  align-items: center;
  padding: 0 6px;
  height: 18px;
  border-radius: 999px;
  font-size: 11px;
  line-height: 1;
  color: var(--dsw-alias-label-secondary, #555);
  background: var(--dsw-alias-bg-module-platform, rgba(128, 128, 128, 0.1));
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.2));
}

.dsh-visualizer-guide-body {
  margin: 4px 0 6px 24px;
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.2));
  border-radius: 8px;
  background: var(--dsw-alias-bg-module-platform, transparent);
  overflow: hidden;
}

.dsh-visualizer-guide-pre {
  margin: 0;
  padding: 10px 12px;
  max-height: 320px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: var(--dsw-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 12px;
  line-height: 1.55;
  color: var(--dsw-alias-label-secondary, #555);
}

.dsh-visualizer-widget-title-tag {
  display: inline-block;
  margin-left: 6px;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--dsw-alias-label-tertiary, #888);
  font-size: inherit;
  line-height: inherit;
  vertical-align: bottom;
}

.dsh-visualizer-turn-tail {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  min-width: 0;
}

.dsh-visualizer-widget-shell {
  width: 100%;
  min-width: 0;
  background: transparent;
  border: none;
  padding: 0;
  margin: 0;
}

.dsh-visualizer-widget-frame {
  display: block;
  width: 100%;
  border: none;
  background: transparent;
  overflow: hidden;
}

.dsh-visualizer-widget-error {
  padding: 8px 10px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--dsw-alias-label-secondary, #666);
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.25));
  border-radius: 8px;
}
`

export const VISUALIZER_PLUGIN_ID = 'dsh-plugin-visualizer'

export function mountPluginStyles(): () => void {
  if (typeof document === 'undefined' || !document.head) {
    return () => {}
  }
  const selector = `style[data-plugin="${VISUALIZER_PLUGIN_ID}"]`
  const existing = document.head.querySelector(selector)
  if (existing) {
    existing.textContent = VISUALIZER_STYLE_TEXT
    return () => {
      existing.remove()
    }
  }
  const styleEl = document.createElement('style')
  styleEl.setAttribute('data-plugin', VISUALIZER_PLUGIN_ID)
  styleEl.textContent = VISUALIZER_STYLE_TEXT
  document.head.appendChild(styleEl)
  return () => {
    styleEl.remove()
  }
}
