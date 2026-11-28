import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { beforeAll, describe, expect, it } from '@jest/globals';

interface AutoItem {
  id: string;
  de: string;
  ru: string;
}

interface AutoSection {
  id: string;
  items: AutoItem[];
}

interface AutoData {
  sections: AutoSection[];
}

interface FakeUtterance {
  text: string;
  lang: string;
  voice: { lang: string } | null;
  onend?: () => void;
  onerror?: () => void;
}

const root = path.resolve(__dirname, '..');

beforeAll(() => {
  execFileSync(process.execPath, [path.join(root, 'scripts', 'build-standalone.mjs')], {
    cwd: root,
    stdio: 'ignore',
  });
});

function createAutoHarness(speechSupported = true) {
  const html = readFileSync(path.join(root, 'index.html'), 'utf8');
  const autoDataMatch = html.match(
    /<script id="auto-data" type="application\/json">([\s\S]*?)<\/script>/,
  );
  const appScripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
  const appScript = appScripts[appScripts.length - 1]?.[1];
  if (!autoDataMatch || !appScript) throw new Error('Generated app data or script is missing.');

  const listeners = new Map<string, (event: { target: Record<string, unknown> }) => void>();
  const windowListeners = new Map<string, () => void>();
  const timers = new Map<number, { callback: () => void; delay: number }>();
  const utterances: FakeUtterance[] = [];
  let nextTimerId = 0;
  let cancelCount = 0;
  const autoData = JSON.parse(autoDataMatch[1]) as AutoData;
  const app = {
    innerHTML: '',
    addEventListener(type: string, handler: (event: { target: Record<string, unknown> }) => void) {
      listeners.set(type, handler);
    },
    querySelector() {
      return { textContent: '' };
    },
    classList: { toggle() {}, remove() {} },
  };
  const storedValues = new Map<string, string>();
  const location = {
    _hash: '#/',
    get hash() {
      return this._hash;
    },
    set hash(value: string) {
      this._hash = value;
      windowListeners.get('hashchange')?.();
    },
  };
  const document = {
    getElementById(id: string) {
      if (id === 'app') return app;
      if (id === 'auto-data') return { textContent: autoDataMatch[1] };
      if (id === 'topic-data') {
        const topicData = html.match(
          /<script id="topic-data" type="application\/json">([\s\S]*?)<\/script>/,
        );
        return { textContent: topicData?.[1] || '[]' };
      }
      return null;
    },
  };
  class Utterance implements FakeUtterance {
    text: string;
    lang = '';
    voice: { lang: string } | null = null;
    onend?: () => void;
    onerror?: () => void;

    constructor(text: string) {
      this.text = text;
    }
  }
  const window: Record<string, unknown> = {
    localStorage: {
      getItem: (key: string) => storedValues.get(key) || null,
      setItem: (key: string, value: string) => storedValues.set(key, value),
      removeItem: (key: string) => storedValues.delete(key),
    },
    addEventListener: (type: string, handler: () => void) => windowListeners.set(type, handler),
    setTimeout: (callback: () => void, delay: number) => {
      const id = ++nextTimerId;
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimeout: (id: number) => timers.delete(id),
    scrollTo() {},
    confirm: () => true,
  };
  if (speechSupported) {
    window.SpeechSynthesisUtterance = Utterance;
    window.speechSynthesis = {
      getVoices: () => [{ lang: 'de-DE' }, { lang: 'ru-RU' }],
      speak: (utterance: FakeUtterance) => utterances.push(utterance),
      cancel: () => {
        cancelCount += 1;
      },
    };
  }

  runInNewContext(appScript, { window, document, location, console });

  return {
    app,
    autoData,
    utterances,
    timers,
    get cancelCount() {
      return cancelCount;
    },
    click(action: string, values: Record<string, string> = {}) {
      const target = {
        dataset: { action, ...values },
        disabled: false,
        closest() {
          return target;
        },
      };
      listeners.get('click')?.({ target });
    },
    change(control: string, checked: boolean) {
      const target = {
        dataset: { autoControl: control },
        checked,
        matches: (selector: string) => selector === 'input[data-auto-control]',
      };
      listeners.get('change')?.({ target });
    },
    setInterval(value: number) {
      const target = {
        dataset: { autoControl: 'interval' },
        value: String(value),
        matches: (selector: string) => selector === 'input[data-auto-control="interval"]',
      };
      listeners.get('input')?.({ target });
    },
    runTimer(delay: number) {
      const entry = [...timers.entries()].find(([, timer]) => timer.delay === delay);
      if (!entry) throw new Error(`No ${delay}ms timer was scheduled.`);
      timers.delete(entry[0]);
      entry[1].callback();
    },
    setHash(hash: string) {
      location.hash = hash;
    },
  };
}

describe('Auto reader', () => {
  it('speaks German then Russian and advances after the selected interval', () => {
    const harness = createAutoHarness();
    harness.click('level', { level: 'Auto' });
    expect(harness.app.innerHTML).toContain('data-action="auto-open"');

    const section = harness.autoData.sections[0];
    harness.click('auto-open', { section: section.id });
    expect(harness.app.innerHTML).toContain('1 / 24');
    expect(harness.utterances[0]).toMatchObject({ text: section.items[0].de, lang: 'de-DE' });
    expect(harness.app.innerHTML).toMatch(/data-auto-control="auto"(?! checked)/);
    expect(harness.app.innerHTML).toMatch(/data-auto-control="russian"(?! checked)/);
    expect(harness.app.innerHTML).toContain('min="100" max="1000" step="100" value="500"');

    harness.change('auto', true);
    harness.change('russian', true);
    harness.setInterval(700);
    harness.utterances[0].onend?.();
    expect([...harness.timers.values()].map(({ delay }) => delay)).toContain(150);

    harness.runTimer(150);
    expect(harness.utterances[1]).toMatchObject({ text: section.items[0].ru, lang: 'ru-RU' });
    harness.utterances[1].onend?.();
    expect([...harness.timers.values()].map(({ delay }) => delay)).toContain(700);

    harness.runTimer(700);
    expect(harness.app.innerHTML).toContain('2 / 24');
    expect(harness.utterances[2]).toMatchObject({ text: section.items[1].de, lang: 'de-DE' });
  });

  it('keeps manual mode stationary until Next and completes instead of looping', () => {
    const harness = createAutoHarness();
    harness.click('level', { level: 'Auto' });
    const section = harness.autoData.sections.find(({ id }) => id === 'examiner-instructions');
    if (!section) throw new Error('Missing examiner instruction section.');

    harness.click('auto-open', { section: section.id });
    harness.utterances[0].onend?.();
    expect(harness.app.innerHTML).toContain('1 / 36');
    expect(harness.timers.size).toBe(0);

    harness.click('auto-next');
    expect(harness.app.innerHTML).toContain('2 / 36');
    expect(harness.cancelCount).toBeGreaterThan(0);

    harness.setHash(`#/auto/${section.id}/${section.items.length - 1}`);
    expect(harness.app.innerHTML).toContain('36 / 36');
    harness.click('auto-next');
    expect(harness.app.innerHTML).toContain('data-action="auto-repeat"');
    expect(harness.app.innerHTML).toContain('data-action="auto-home"');
  });

  it('reports speech errors and keeps Next available', () => {
    const harness = createAutoHarness();
    harness.click('level', { level: 'Auto' });
    harness.click('auto-open', { section: harness.autoData.sections[0].id });
    harness.utterances[0].onerror?.();

    expect(harness.app.innerHTML).toContain('Не удалось озвучить элемент');
    expect(harness.app.innerHTML).toContain('data-action="auto-next"');
    expect(harness.app.innerHTML).not.toMatch(/data-auto-control="auto" checked/);
  });

  it('keeps manual navigation available when speech synthesis is unsupported', () => {
    const harness = createAutoHarness(false);
    harness.click('level', { level: 'Auto' });
    harness.click('auto-open', { section: harness.autoData.sections[0].id });

    expect(harness.app.innerHTML).toContain('Озвучивание не поддерживается');
    expect(harness.app.innerHTML).toMatch(/data-auto-control="auto" disabled/);
    harness.click('auto-next');
    expect(harness.app.innerHTML).toContain('2 / 24');
  });
});
