import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

/**
 * Design tokens copied from briananders.com (src/styles/system/_tokens.scss and
 * variables/_colors.scss at commit ca23cd1). The side panel must render with the
 * same values the site ships, so a drift on either side fails here first.
 */
const SITE_TOKENS: Readonly<Record<string, string>> = {
  '--color-bg': '#212121',
  '--color-surface-1': '#2D2D2D',
  '--color-surface-2': '#424242',
  '--color-surface-3': '#616161',
  '--color-border': '#757575',
  '--color-border-strong': '#9E9E9E',
  '--color-divider': 'rgba(255, 255, 255, 0.08)',
  '--color-text': '#FFFFFF',
  '--color-text-muted': '#BDBDBD',
  '--color-text-subtle': '#757575',
  '--color-text-inverse': '#212121',
  '--color-primary-50': '#FFF3E0',
  '--color-primary-100': '#FFE0B2',
  '--color-primary-300': '#FFA726',
  '--color-primary-500': '#F57F17',
  '--color-primary-600': '#E65100',
  '--color-primary-700': '#BF360C',
  '--color-accent-teal': '#22D3EE',
  '--color-success': '#34D399',
  '--color-warning': '#FBBF24',
  '--color-danger': '#F87171',
  '--color-info': '#60A5FA',
  '--radius-xs': '4px',
  '--radius-sm': '8px',
  '--radius-md': '12px',
  '--radius-lg': '20px',
  '--radius-pill': '999px',
  '--unit': '4px',
  '--fs-2xs': '0.75rem',
  '--fs-xs': '0.8125rem',
  '--fs-sm': '0.875rem',
  '--fs-md': '1rem',
  '--fs-lg': '1.125rem',
  '--fs-xl': '1.375rem',
  '--fw-regular': '400',
  '--fw-medium': '500',
  '--fw-semibold': '500',
  '--fw-bold': '700',
  '--lh-tight': '1.15',
  '--lh-snug': '1.3',
  '--lh-normal': '1.55',
  '--dur-1': '120ms',
  '--dur-2': '200ms',
  '--dur-3': '320ms',
  '--ease-standard': 'cubic-bezier(0.2, 0.0, 0.0, 1.0)',
  '--chart-mark': 'var(--color-primary-500)',
  '--chart-mark-muted': 'var(--color-border)',
  '--chart-ordinal-1': 'var(--color-primary-100)',
  '--chart-ordinal-2': 'var(--color-primary-300)',
  '--chart-ordinal-3': 'var(--color-primary-500)',
  '--chart-ordinal-4': 'var(--color-primary-600)',
  '--chart-other': 'var(--color-border)',
  '--focus-ring': '0 0 0 2px var(--color-bg), 0 0 0 4px var(--color-primary-500)',
  '--elev-glow-primary': '0 0 0 1px rgba(249, 115, 22, 0.4), 0 8px 24px rgba(249, 115, 22, 0.18)',
};

/**
 * Read every custom-property declaration from a stylesheet into a name → value map.
 * Later declarations win, matching the cascade for a single :root rule.
 */
function readCustomProperties(css: string): Map<string, string> {
  const declarations = new Map<string, string>();
  const pattern = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  for (const match of css.matchAll(pattern)) {
    const name = match[1];
    const value = match[2];
    if (name !== undefined && value !== undefined) {
      declarations.set(name, value.trim());
    }
  }
  return declarations;
}

/**
 * Return the body of the first `:root { … }` rule: the default token set. Later rules,
 * such as the reduced-motion override, are deliberately excluded.
 */
function firstRootBlock(css: string): string {
  const start = css.indexOf(':root {');
  if (start < 0) {
    return '';
  }
  const end = css.indexOf('}', start);
  if (end < 0) {
    return '';
  }
  return css.slice(start, end);
}

const SIDE_PANEL_CSS_PATH = path.resolve('extension', 'sidepanel', 'sidepanel.css');

describe('side panel briananders.com design tokens', () => {
  it('declares every site token with the exact value briananders.com ships', () => {
    const declared = readCustomProperties(firstRootBlock(fs.readFileSync(SIDE_PANEL_CSS_PATH, 'utf-8')));
    for (const [name, expected] of Object.entries(SITE_TOKENS)) {
      assert.strictEqual(
        declared.get(name)?.toUpperCase(),
        expected.toUpperCase(),
        `${name} must match briananders.com`
      );
    }
  });

  it('is dark-only like the site and carries no light palette or per-type rainbow', () => {
    const css = fs.readFileSync(SIDE_PANEL_CSS_PATH, 'utf-8');
    assert.match(css, /color-scheme:\s*dark;/);
    assert.doesNotMatch(css, /light-dark\(/);
    assert.doesNotMatch(css, /prefers-color-scheme/);
    assert.doesNotMatch(css, /--type-[a-z]+\s*:/);
  });

  it('reads colors only through tokens outside the token block', () => {
    const css = fs.readFileSync(SIDE_PANEL_CSS_PATH, 'utf-8');
    const tokenBlockEnd = css.indexOf('@layer base {');
    assert.ok(tokenBlockEnd > 0, 'token layer must precede the base layer');
    const componentCss = css.slice(tokenBlockEnd);
    assert.deepStrictEqual(componentCss.match(/#[0-9a-f]{3,8}\b|rgba?\(/gi) ?? [], []);
  });

  it('declares the meta color-scheme as dark only', () => {
    const html = fs.readFileSync(path.resolve('extension', 'sidepanel', 'sidepanel.html'), 'utf-8');
    assert.match(html, /<meta name="color-scheme" content="dark" \/>/);
  });

  it('rejects a stylesheet whose token drifts from the site', () => {
    const drifted = readCustomProperties(':root { --color-bg: #0b1120; --color-bg: #212121; --radius-md: 10px; }');
    assert.strictEqual(drifted.get('--color-bg'), '#212121');
    assert.notStrictEqual(drifted.get('--radius-md'), SITE_TOKENS['--radius-md']);
    assert.strictEqual(readCustomProperties('').size, 0);
    assert.strictEqual(firstRootBlock('body { color: red; }'), '');
    assert.strictEqual(firstRootBlock(':root { --unit: 4px;'), '');
    assert.strictEqual(
      readCustomProperties(firstRootBlock(':root { --dur-1: 120ms; } @media x { :root { --dur-1: 0.01ms; } }')).get('--dur-1'),
      '120ms'
    );
  });

  it('flattens motion for reduced-motion users', () => {
    const css = fs.readFileSync(SIDE_PANEL_CSS_PATH, 'utf-8');
    const reduced = css.slice(css.indexOf('prefers-reduced-motion: reduce'));
    assert.strictEqual(readCustomProperties(firstRootBlock(reduced)).get('--dur-2'), '0.01ms');
  });
});
