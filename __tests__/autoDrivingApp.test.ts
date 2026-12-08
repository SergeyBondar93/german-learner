import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { beforeAll, describe, expect, it } from '@jest/globals';

interface AutoItem {
  id: string;
  de: string;
  ru: string;
  sentenceDe: string;
}

interface AutoSection {
  id: string;
  titleRu: string;
  type: 'vocabulary' | 'phrase';
  items: AutoItem[];
}

interface AutoData {
  sections: AutoSection[];
}

interface WordEntry {
  word: string;
  spoken: string;
  partOfSpeech: string;
  translations: string[];
  synonyms: Array<{ word: string; translation: string }>;
  example: { de: string; ru: string };
  participleI?: string;
  participleII?: string;
  plural?: string | null;
}

interface WordsData {
  words: WordEntry[];
}

interface EnglishWordEntry {
  word: string;
  partOfSpeech: string;
  entryType?: string;
  translations: string[];
  synonyms: Array<{ word: string; translation?: string }>;
  example: { en: string; ru: string };
  pastForm?: string;
  pastSimple?: string;
  pastParticiple?: string;
  plural?: string | null;
}

interface EnglishWordsData {
  words: EnglishWordEntry[];
}

interface VerbPrepositionEntry {
  id: string;
  verb: string;
  preposition: string;
  case: string;
  translation: string;
  examples: Array<{ de: string; ru: string }>;
}

interface VerbPrepositionsData {
  entries: VerbPrepositionEntry[];
}

interface FakeUtterance {
  text: string;
  lang: string;
  rate: number;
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

function createAutoHarness(
  speechSupported = true,
  initialStored: Record<string, string> = {},
  randomValues?: number[],
) {
  const html = readFileSync(path.join(root, 'index.html'), 'utf8');
  const autoDataMatch = html.match(
    /<script id="auto-data" type="application\/json">([\s\S]*?)<\/script>/,
  );
  const verbPrepositionsDataMatch = html.match(
    /<script id="verb-prepositions-data" type="application\/json">([\s\S]*?)<\/script>/,
  );
  const wordsDataMatch = html.match(
    /<script id="words-data" type="application\/json">([\s\S]*?)<\/script>/,
  );
  const wordsEnDataMatch = html.match(
    /<script id="words-en-data" type="application\/json">([\s\S]*?)<\/script>/,
  );
  const appScripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
  const appScript = appScripts[appScripts.length - 1]?.[1];
  if (
    !autoDataMatch ||
    !verbPrepositionsDataMatch ||
    !wordsDataMatch ||
    !wordsEnDataMatch ||
    !appScript
  ) {
    throw new Error('Generated app data or script is missing.');
  }

  const listeners = new Map<string, (event: { target: Record<string, unknown> }) => void>();
  const windowListeners = new Map<string, () => void>();
  const timers = new Map<number, { callback: () => void; delay: number }>();
  const utterances: FakeUtterance[] = [];
  let nextTimerId = 0;
  let cancelCount = 0;
  const autoData = JSON.parse(autoDataMatch[1]) as AutoData;
  const verbPrepositionsData = JSON.parse(verbPrepositionsDataMatch[1]) as VerbPrepositionsData;
  const wordsData = JSON.parse(wordsDataMatch[1]) as WordsData;
  const wordsEnData = JSON.parse(wordsEnDataMatch[1]) as EnglishWordsData;
  const searchResults = { innerHTML: '' };
  let topicListScrollCount = 0;
  let practiceProgressScrollCount = 0;
  const topicList = { scrollIntoView: () => topicListScrollCount += 1 };
  const practiceProgress = { scrollIntoView: () => practiceProgressScrollCount += 1 };
  const app = {
    innerHTML: '',
    addEventListener(type: string, handler: (event: { target: Record<string, unknown> }) => void) {
      listeners.set(type, handler);
    },
    querySelector(selector: string) {
      if (selector === '[data-auto-search-results]') return searchResults;
      if (selector === '[data-topic-list]') return topicList;
      if (selector === '[data-practice-progress]') return practiceProgress;
      return { textContent: '' };
    },
    classList: { toggle() {}, remove() {} },
  };
  const storedValues = new Map<string, string>(Object.entries(initialStored));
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
  const math = Object.create(Math) as typeof Math;
  let randomValueIndex = 0;
  math.random = () => randomValues
    ? randomValues[randomValueIndex++] ?? 0
    : Math.random();
  const document = {
    getElementById(id: string) {
      if (id === 'app') return app;
      if (id === 'auto-data') return { textContent: autoDataMatch[1] };
      if (id === 'verb-prepositions-data') return { textContent: verbPrepositionsDataMatch[1] };
      if (id === 'words-data') return { textContent: wordsDataMatch[1] };
      if (id === 'words-en-data') return { textContent: wordsEnDataMatch[1] };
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
    rate = 1;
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

  runInNewContext(appScript, { window, document, location, console, Math: math });

  return {
    app,
    autoData,
    verbPrepositionsData,
    wordsData,
    wordsEnData,
    utterances,
    timers,
    getStored(key: string) {
      return storedValues.get(key) || null;
    },
    get cancelCount() {
      return cancelCount;
    },
    get searchResults() {
      return searchResults.innerHTML;
    },
    get topicListScrollCount() {
      return topicListScrollCount;
    },
    get practiceProgressScrollCount() {
      return practiceProgressScrollCount;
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
    setRate(value: number) {
      const target = {
        dataset: { autoControl: 'rate' },
        value: String(value),
        matches: (selector: string) => selector === 'input[data-auto-control="rate"]',
      };
      listeners.get('input')?.({ target });
    },
    search(query: string) {
      const target = {
        value: query,
        matches: (selector: string) => selector === 'input[data-auto-search]',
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
  it('scrolls to the topic list when switching levels', () => {
    const harness = createAutoHarness();
    harness.click('level', { level: 'B1' });
    expect(harness.app.innerHTML).toContain('aria-label="Темы: Уровень B1"');
    expect(harness.topicListScrollCount).toBe(1);

    harness.click('level', { level: 'Auto' });
    expect(harness.app.innerHTML).toContain('aria-label="Темы авто"');
    expect(harness.topicListScrollCount).toBe(2);

    harness.click('level', { level: 'Words DE' });
    expect(harness.app.innerHTML).toContain('aria-label="Словарь Words DE"');
    expect(harness.topicListScrollCount).toBe(3);
  });

  it('keeps all dictionary entries and shows word forms and examples in the Words reader', () => {
    const harness = createAutoHarness();
    expect(harness.wordsData.words).toHaveLength(4260);

    harness.click('level', { level: 'Words DE' });
    expect(harness.app.innerHTML).toContain('data-action="words-open"');
    harness.click('words-open');

    const first = harness.wordsData.words[0];
    expect(harness.practiceProgressScrollCount).toBeGreaterThan(0);
    expect(harness.app.innerHTML).toContain('data-practice-progress');
    expect(harness.app.innerHTML).toContain(first.word);
    expect(harness.app.innerHTML).toContain(first.translations[0]);
    expect(harness.app.innerHTML).toContain(first.example.de);
    expect(harness.utterances[0]).toMatchObject({
      text: first.spoken,
      lang: 'de-DE',
      rate: 1.25,
    });
    expect(harness.app.innerHTML).toMatch(/data-auto-control="auto" checked/);
    expect(harness.app.innerHTML).toMatch(/data-auto-control="russian" checked/);
    expect(harness.app.innerHTML).toMatch(/data-auto-control="forms"(?![^>]*checked)/);

    const verbIndex = harness.wordsData.words.findIndex((word) => word.participleI);
    const verb = harness.wordsData.words[verbIndex];
    harness.setHash(`#/words/${verbIndex}`);
    expect(harness.app.innerHTML).toContain(verb.participleI || '');
    expect(harness.app.innerHTML).toContain(verb.participleII || '');
    expect(harness.app.innerHTML).toContain('Partizip I · Partizip II');
  });

  it('shows verb participles, noun plurals, and applicable adjective superlatives under the word', () => {
    const harness = createAutoHarness();
    harness.click('level', { level: 'Words DE' });
    harness.click('words-open');

    const verbIndex = harness.wordsData.words.findIndex((word) => word.participleI);
    const verb = harness.wordsData.words[verbIndex];
    harness.setHash(`#/words/${verbIndex}`);
    expect(harness.app.innerHTML).toContain(
      `<p class="words-pos"><span lang="de">${verb.participleI} / ${verb.participleII}</span></p>`,
    );
    expect(harness.app.innerHTML).not.toContain('Partizip I / Partizip II:');

    const nounIndex = harness.wordsData.words.findIndex((word) => word.word === 'die Straße');
    harness.setHash(`#/words/${nounIndex}`);
    expect(harness.app.innerHTML).toContain(
      '<p class="words-pos"><span lang="de">die Straßen</span></p>',
    );
    expect(harness.app.innerHTML).not.toContain('Множественное число:');

    const adjectiveIndex = harness.wordsData.words.findIndex((word) => word.word === 'gut');
    harness.setHash(`#/words/${adjectiveIndex}`);
    expect(harness.app.innerHTML).toContain(
      '<p class="words-pos"><span lang="de">am besten</span></p>',
    );
    expect(harness.app.innerHTML).not.toContain('Превосходная степень:');
    expect(harness.app.innerHTML).not.toContain('>Прилагательное</p>');

    const regularAdjectiveIndex = harness.wordsData.words.findIndex((word) => word.word === 'typisch');
    harness.setHash(`#/words/${regularAdjectiveIndex}`);
    expect(harness.app.innerHTML).toContain('am typischsten');

    const ungradableIndex = harness.wordsData.words.findIndex((word) => word.word === 'einzig');
    harness.setHash(`#/words/${ungradableIndex}`);
    expect(harness.app.innerHTML).toContain('>Прилагательное</p>');
    expect(harness.app.innerHTML).not.toContain('am einzigsten');
  });

  it('shows previous and autoplay controls in the Words card and syncs autoplay with its checkbox', () => {
    const harness = createAutoHarness();
    harness.click('level', { level: 'Words DE' });
    harness.click('words-open');

    expect(harness.app.innerHTML).toContain('class="words-card-header"');
    expect(harness.app.innerHTML).toContain('data-action="auto-previous"');
    expect(harness.app.innerHTML).toContain('data-action="auto-toggle" aria-pressed="true"');
    expect(harness.app.innerHTML).toContain('Стоп авто');
    expect(harness.app.innerHTML).toMatch(/data-auto-control="auto" checked/);

    harness.click('auto-toggle');
    expect(harness.app.innerHTML).toContain('data-action="auto-toggle" aria-pressed="false"');
    expect(harness.app.innerHTML).toContain('Старт авто');
    expect(harness.app.innerHTML).toMatch(/data-auto-control="auto"(?![^>]*checked)/);
    expect(JSON.parse(harness.getStored('wort-fuer-wort-words-settings-v1') || '{}').autoEnabled)
      .toBe(false);

    harness.utterances[0].onend?.();
    harness.runTimer(70);
    harness.utterances[1].onend?.();
    expect(harness.timers.size).toBe(0);

    harness.click('auto-toggle');
    expect(harness.app.innerHTML).toContain('data-action="auto-toggle" aria-pressed="true"');
    expect(harness.app.innerHTML).toMatch(/data-auto-control="auto" checked/);
    expect([...harness.timers.values()].map(({ delay }) => delay)).toContain(250);
    harness.runTimer(250);
    expect(harness.app.innerHTML).toContain('2 / 4260');
  });

  it('disables and persists autoplay when navigating to the previous word', () => {
    const harness = createAutoHarness();
    harness.click('level', { level: 'Words DE' });
    harness.click('words-open');
    harness.setHash('#/words/1');
    expect(harness.app.innerHTML).toMatch(/data-auto-control="auto" checked/);

    harness.click('auto-previous');

    expect(harness.app.innerHTML).toContain('1 / 4260');
    expect(harness.app.innerHTML).toMatch(/data-auto-control="auto"(?![^>]*checked)/);
    expect(JSON.parse(harness.getStored('wort-fuer-wort-words-settings-v1') || '{}').autoEnabled)
      .toBe(false);

    harness.utterances.at(-1)?.onend?.();
    harness.runTimer(70);
    harness.utterances.at(-1)?.onend?.();
    expect(harness.timers.size).toBe(0);
  });

  it('plays the selected word form 100ms after German and before Russian', () => {
    const harness = createAutoHarness();
    harness.click('level', { level: 'Words DE' });
    harness.click('words-open');

    const verbIndex = harness.wordsData.words.findIndex((word) => word.participleI);
    const verb = harness.wordsData.words[verbIndex];
    harness.setHash(`#/words/${verbIndex}`);
    harness.change('forms', true);
    expect(harness.app.innerHTML).toMatch(/data-auto-control="forms" checked/);

    harness.utterances.at(-1)?.onend?.();
    expect([...harness.timers.values()].map(({ delay }) => delay)).toContain(100);
    harness.runTimer(100);
    expect(harness.utterances.at(-1)).toMatchObject({
      text: `${verb.participleI} / ${verb.participleII}`,
      lang: 'de-DE',
    });

    harness.utterances.at(-1)?.onend?.();
    expect([...harness.timers.values()].map(({ delay }) => delay)).toContain(70);
    harness.runTimer(70);
    expect(harness.utterances.at(-1)).toMatchObject({
      text: verb.translations.join('; '),
      lang: 'ru-RU',
    });
  });

  it('loops the Words deck and counts full rounds', () => {
    const harness = createAutoHarness();
    harness.click('level', { level: 'Words DE' });
    harness.click('words-open');
    harness.setHash(`#/words/${harness.wordsData.words.length - 1}`);
    harness.click('auto-next');

    expect(harness.app.innerHTML).toContain('1 / 4260');
    expect(harness.app.innerHTML).toContain(harness.wordsData.words[0].word);
    expect(JSON.parse(harness.getStored('wort-fuer-wort-auto-rounds-v1') || '{}')).toEqual({
      words: 1,
    });
  });

  it('shows settings first, speaks at the selected rate, then advances after the selected pause', () => {
    const harness = createAutoHarness();
    harness.click('level', { level: 'Auto' });
    expect(harness.app.innerHTML).toContain('data-action="auto-open"');

    const section = harness.autoData.sections[0];
    harness.click('auto-open', { section: section.id });
    expect(harness.app.innerHTML).toContain('1 / 24');
    expect(harness.practiceProgressScrollCount).toBeGreaterThan(0);
    expect(harness.app.innerHTML).toContain('data-practice-progress');
    expect(harness.utterances[0]).toMatchObject({
      text: section.items[0].de,
      lang: 'de-DE',
      rate: 1.25,
    });
    expect(harness.app.innerHTML).toMatch(/data-auto-control="auto" checked/);
    expect(harness.app.innerHTML).toMatch(/data-auto-control="russian" checked/);
    expect(harness.app.innerHTML).not.toContain('data-auto-control="forms"');
    expect(harness.app.innerHTML).toMatch(/data-auto-control="example"(?! checked)/);
    expect(harness.app.innerHTML).toContain(section.items[0].sentenceDe);
    expect(harness.app.innerHTML).toMatch(/data-action="auto-previous"[^>]*disabled/);
    expect(harness.app.innerHTML).toContain('data-action="auto-toggle" aria-pressed="true"');
    expect(harness.app.innerHTML).toContain('Стоп авто');
    expect(harness.app.innerHTML).toContain('>‹ Назад</button>');
    expect(harness.app.innerHTML).toContain('min="100" max="1000" step="50" value="250"');
    expect(harness.app.innerHTML).toContain('min="0.7" max="2.5" step="0.05" value="1.25"');
    expect(harness.app.innerHTML).toContain('data-auto-rate-output>1.25×');
    expect(harness.app.innerHTML.indexOf('auto-settings-panel')).toBeLessThan(
      harness.app.innerHTML.indexOf('auto-card'),
    );

    harness.change('auto', true);
    harness.change('russian', true);
    harness.change('example', true);
    harness.setInterval(700);
    harness.setRate(1.8);
    harness.utterances[0].onend?.();
    expect([...harness.timers.values()].map(({ delay }) => delay)).toContain(70);

    harness.runTimer(70);
    expect(harness.utterances[1]).toMatchObject({
      text: section.items[0].ru,
      lang: 'ru-RU',
      rate: 1.8,
    });

    harness.utterances[1].onend?.();
    expect([...harness.timers.values()].map(({ delay }) => delay)).toContain(70);

    harness.runTimer(70);
    expect(harness.utterances[2]).toMatchObject({
      text: section.items[0].sentenceDe,
      lang: 'de-DE',
      rate: 1.8,
    });
    harness.utterances[2].onend?.();
    expect([...harness.timers.values()].map(({ delay }) => delay)).toContain(700);

    harness.runTimer(700);
    expect(harness.app.innerHTML).toContain('2 / 24');
    expect(harness.app.innerHTML).toMatch(/data-action="auto-previous"(?![^>]*disabled)/);
    expect(harness.utterances[3]).toMatchObject({
      text: section.items[1].de,
      lang: 'de-DE',
      rate: 1.8,
    });
  });

  it('lets Auto pause playback and navigate back with the card controls', () => {
    const harness = createAutoHarness();
    const section = harness.autoData.sections[0];
    harness.click('level', { level: 'Auto' });
    harness.click('auto-open', { section: section.id });

    harness.click('auto-toggle');
    expect(harness.app.innerHTML).toContain('data-action="auto-toggle" aria-pressed="false"');
    expect(harness.app.innerHTML).toContain('Старт авто');
    expect(harness.app.innerHTML).toMatch(/data-auto-control="auto"(?![^>]*checked)/);

    harness.click('auto-next');
    expect(harness.app.innerHTML).toContain('2 / 24');
    expect(harness.app.innerHTML).toMatch(/data-action="auto-previous"(?![^>]*disabled)/);
    harness.click('auto-previous');
    expect(harness.app.innerHTML).toContain('1 / 24');
    expect(harness.app.innerHTML).toContain('Старт авто');
  });

  it('persists separate Auto and Words settings and restores them across topics', () => {
    const harness = createAutoHarness();
    const firstSection = harness.autoData.sections[0];
    const secondSection = harness.autoData.sections[1];

    harness.click('level', { level: 'Auto' });
    harness.click('auto-open', { section: firstSection.id });
    harness.change('auto', false);
    harness.change('russian', false);
    harness.change('example', true);
    harness.setInterval(700);
    harness.setRate(1.8);

    expect(JSON.parse(harness.getStored('wort-fuer-wort-auto-settings-v1') || '{}')).toEqual({
      autoEnabled: false,
      autoRussianEnabled: false,
      autoIntervalMs: 700,
      autoSpeechRate: 1.8,
      autoExampleEnabled: true,
      autoFormsEnabled: false,
    });

    harness.click('auto-home');
    harness.click('auto-open', { section: secondSection.id });
    expect(harness.app.innerHTML).toMatch(/data-auto-control="auto"(?![^>]*checked)/);
    expect(harness.app.innerHTML).toMatch(/data-auto-control="russian"(?![^>]*checked)/);
    expect(harness.app.innerHTML).toMatch(/data-auto-control="example" checked/);
    expect(harness.app.innerHTML).toContain('value="700"');
    expect(harness.app.innerHTML).toContain('value="1.8"');

    harness.click('auto-home');
    harness.click('level', { level: 'Words DE' });
    harness.click('words-open');
    harness.change('auto', true);
    harness.change('russian', true);
    harness.change('example', false);
    harness.change('forms', true);
    harness.setInterval(300);
    harness.setRate(1.1);
    expect(JSON.parse(harness.getStored('wort-fuer-wort-words-settings-v1') || '{}')).toEqual({
      autoEnabled: true,
      autoRussianEnabled: true,
      autoIntervalMs: 300,
      autoSpeechRate: 1.1,
      autoExampleEnabled: false,
      autoFormsEnabled: true,
    });

    harness.click('words-home');
    harness.click('level', { level: 'Auto' });
    harness.click('auto-open', { section: firstSection.id });
    expect(harness.app.innerHTML).toContain('value="700"');
    expect(harness.app.innerHTML).toContain('value="1.8"');
  });

  it('loads saved settings on startup for Auto and Words decks', () => {
    const autoSettings = JSON.stringify({
      autoEnabled: false,
      autoRussianEnabled: false,
      autoIntervalMs: 600,
      autoSpeechRate: 1.5,
      autoExampleEnabled: true,
    });
    const wordsSettings = JSON.stringify({
      autoEnabled: true,
      autoRussianEnabled: false,
      autoIntervalMs: 350,
      autoSpeechRate: 1.05,
      autoExampleEnabled: true,
    });
    const harness = createAutoHarness(true, {
      'wort-fuer-wort-auto-settings-v1': autoSettings,
      'wort-fuer-wort-words-settings-v1': wordsSettings,
    });

    harness.click('level', { level: 'Auto' });
    harness.click('auto-open', { section: harness.autoData.sections[0].id });
    expect(harness.app.innerHTML).toContain('value="600"');
    expect(harness.app.innerHTML).toContain('value="1.5"');

    harness.click('auto-home');
    harness.click('level', { level: 'Words DE' });
    harness.click('words-open');
    expect(harness.app.innerHTML).toContain('value="350"');
    expect(harness.app.innerHTML).toContain('value="1.05"');
    expect(harness.app.innerHTML).toMatch(/data-auto-control="forms"(?![^>]*checked)/);
  });

  it('does not repeat full phrases in phrase-based Auto themes', () => {
    const harness = createAutoHarness();
    const phraseSections = harness.autoData.sections.filter(({ type }) => type === 'phrase');
    expect(phraseSections.map(({ id }) => id)).toEqual([
      'examiner-instructions',
      'vehicle-check-phrases',
    ]);

    for (const section of phraseSections) {
      harness.click('level', { level: 'Auto' });
      harness.click('auto-open', { section: section.id });
      harness.change('russian', false);
      harness.change('example', true);

      expect(harness.utterances.at(-1)).toMatchObject({
        text: section.items[0].de,
        lang: 'de-DE',
      });
      harness.utterances.at(-1)?.onend?.();
      expect(harness.timers.size).toBe(1);
      harness.runTimer(250);
      expect(harness.app.innerHTML).toContain('2 / ' + section.items.length);
    }
  });

  it('restores the last Words position in a new session', () => {
    const harness = createAutoHarness();
    harness.click('level', { level: 'Words DE' });
    harness.click('words-open');

    harness.setHash('#/words/299');
    expect(harness.app.innerHTML).toContain('300 / 4260');
    expect(harness.getStored('wort-fuer-wort-words-position-v1')).toBe('299');

    const restored = createAutoHarness(true, {
      'wort-fuer-wort-words-position-v1': '299',
    });
    restored.click('level', { level: 'Words DE' });
    restored.click('words-open');
    expect(restored.app.innerHTML).toContain('300 / 4260');
  });

  it('counts completed topic rounds and automatically wraps to the first topic', () => {
    const harness = createAutoHarness();
    harness.click('level', { level: 'Auto' });
    const section = harness.autoData.sections.find(({ id }) => id === 'examiner-instructions');
    if (!section) throw new Error('Missing examiner instruction section.');

    harness.click('auto-open', { section: section.id });
    harness.change('auto', false);
    harness.utterances[0].onend?.();
    harness.runTimer(70);
    harness.utterances[1].onend?.();
    expect(harness.app.innerHTML).toContain('1 / 36');
    expect(harness.timers.size).toBe(0);

    harness.click('auto-next');
    expect(harness.app.innerHTML).toContain('2 / 36');
    expect(harness.cancelCount).toBeGreaterThan(0);
    harness.click('auto-previous');
    expect(harness.app.innerHTML).toContain('1 / 36');
    expect(harness.utterances.at(-1)).toMatchObject({
      text: section.items[0].de,
      lang: 'de-DE',
    });

    harness.setHash(`#/auto/${section.id}/${section.items.length - 1}`);
    expect(harness.app.innerHTML).toContain('36 / 36');
    harness.click('auto-next');
    const lastSection = harness.autoData.sections[harness.autoData.sections.length - 1];
    expect(lastSection.id).toBe('vehicle-check-phrases');
    expect(harness.app.innerHTML).toContain('1 / 35');
    expect(harness.app.innerHTML).toContain(lastSection.items[0].de);

    harness.setHash(`#/auto/${lastSection.id}/${lastSection.items.length - 1}`);
    harness.click('auto-next');
    const firstSection = harness.autoData.sections[0];
    expect(harness.app.innerHTML).toContain('1 / 24');
    expect(harness.app.innerHTML).toContain(firstSection.items[0].de);

    const savedRounds = JSON.parse(
      harness.getStored('wort-fuer-wort-auto-rounds-v1') || '{}',
    ) as Record<string, number>;
    expect(savedRounds).toEqual({
      [section.id]: 1,
      [lastSection.id]: 1,
    });

    harness.click('auto-home');
    const firstCardStart = harness.app.innerHTML.indexOf(`data-section="${section.id}"`);
    const firstCardEnd = harness.app.innerHTML.indexOf('</button>', firstCardStart);
    expect(harness.app.innerHTML.slice(firstCardStart, firstCardEnd)).toContain('Кругов: 1');
    const lastCardStart = harness.app.innerHTML.indexOf(`data-section="${lastSection.id}"`);
    const lastCardEnd = harness.app.innerHTML.indexOf('</button>', lastCardStart);
    expect(harness.app.innerHTML.slice(lastCardStart, lastCardEnd)).toContain('Кругов: 1');
  });

  it('opens a topic list without starting speech and keeps each German example visible', () => {
    const harness = createAutoHarness();
    harness.click('level', { level: 'Auto' });
    const section = harness.autoData.sections[0];

    expect(harness.app.innerHTML).toContain('class="auto-topic-row"');
    expect(harness.app.innerHTML).toContain('data-action="auto-list-open"');
    expect(harness.app.innerHTML).toContain('aria-label="Открыть список: ' + section.titleRu + '"');
    expect(harness.app.innerHTML).toContain('<svg viewBox="0 0 24 24" aria-hidden="true"');
    harness.click('auto-list-open', { section: section.id });

    expect(harness.app.innerHTML).toContain('AUTO · СПИСОК');
    expect(harness.app.innerHTML).toContain(section.items[0].de);
    expect(harness.app.innerHTML).toContain(section.items[0].ru);
    expect(harness.app.innerHTML).toContain(section.items[0].sentenceDe);
    expect(harness.utterances).toHaveLength(0);

    harness.click('auto-home');
    harness.click('auto-open', { section: section.id });
    expect(harness.utterances[0]).toMatchObject({ text: section.items[0].de, lang: 'de-DE' });
  });

  it('searches German and Russian text with umlaut normalization and typo tolerance', () => {
    const harness = createAutoHarness();
    harness.click('level', { level: 'Auto' });

    harness.search('kuhlmittel');
    expect(harness.searchResults).toContain('das Kühlmittel');

    harness.search('vorfahrtstrasse');
    expect(harness.searchResults).toContain('die Vorfahrtstraße');

    harness.search('перекресток');
    expect(harness.searchResults).toContain('die Kreuzung');

    harness.search('kreuzun');
    expect(harness.searchResults).toContain('die Kreuzung');

    harness.search('nothing-matches-this');
    expect(harness.searchResults).toContain('Ничего не найдено');

    harness.search('kuhlmittel');
    harness.click('auto-search-open', { section: 'fluids-and-engine', item: 'das-kuehlmittel' });
    expect(harness.app.innerHTML).toContain('AUTO · СПИСОК');
    expect(harness.app.innerHTML).toContain('class="auto-list-item is-search-match" data-auto-list-item="das-kuehlmittel"');
  });

  it('searches dictionary translations and resolves matching words in the Words reader', () => {
    const harness = createAutoHarness();
    const streetIndex = harness.wordsData.words.findIndex((word) => word.word === 'die Straße');
    expect(streetIndex).toBeGreaterThanOrEqual(0);

    harness.click('level', { level: 'Words DE' });
    harness.search('улица');
    expect(harness.searchResults).toContain('die Straße');

    harness.search('strase');
    expect(harness.searchResults).toContain('die Straße');
    harness.click('words-search-open', { index: String(streetIndex) });
    expect(harness.app.innerHTML).toContain('die Straße');
    expect(harness.app.innerHTML).toContain(`${streetIndex + 1} / 4260`);
  });

  it('runs Words EN independently with English speech, forms, and search navigation', () => {
    const harness = createAutoHarness();
    expect(harness.wordsEnData.words).toHaveLength(7094);

    harness.click('level', { level: 'Words EN' });
    expect(harness.app.innerHTML).toContain('aria-label="Словарь Words EN"');
    expect(harness.app.innerHTML).toContain('words-en-open');
    harness.click('words-en-open');

    const first = harness.wordsEnData.words[0];
    expect(harness.app.innerHTML).toContain('WORDS EN');
    expect(harness.app.innerHTML).toContain(`lang="en">${first.word}</p>`);
    expect(harness.app.innerHTML).toContain(first.translations[0]);
    expect(harness.utterances[0]).toMatchObject({
      text: first.word,
      lang: 'en-US',
      rate: 1.25,
    });

    const giveUpIndex = harness.wordsEnData.words.findIndex((word) => word.word === 'give up');
    harness.setHash(`#/words-en/${giveUpIndex}`);
    expect(harness.app.innerHTML).toContain('gave up');
    expect(harness.app.innerHTML).toContain('given up');
    expect(harness.app.innerHTML).toContain('2-я и 3-я формы');

    const houseIndex = harness.wordsEnData.words.findIndex((word) => word.word === 'house');
    harness.search('house');
    expect(harness.searchResults).toContain('house');
    harness.click('words-search-open', { index: String(houseIndex), deck: 'words-en' });
    expect(harness.app.innerHTML).toContain('houses');
    expect(harness.app.innerHTML).toContain(`${houseIndex + 1} / 7094`);
    expect(harness.getStored('wort-fuer-wort-words-en-position-v1')).toBe(String(houseIndex));

    harness.change('auto', false);
    expect(JSON.parse(harness.getStored('wort-fuer-wort-words-en-settings-v1') || '{}').autoEnabled)
      .toBe(false);
    expect(harness.getStored('wort-fuer-wort-words-settings-v1')).toBeNull();

    harness.setHash(`#/words-en/${harness.wordsEnData.words.length - 1}`);
    harness.click('auto-next');
    expect(harness.app.innerHTML).toContain('1 / 7094');
    expect(JSON.parse(harness.getStored('wort-fuer-wort-auto-rounds-v1') || '{}')['words-en'])
      .toBe(1);
  });

  it('trains verb-preposition patterns with a sampled example and independent settings', () => {
    const harness = createAutoHarness();
    const entries = harness.verbPrepositionsData.entries;
    const first = entries[0];
    expect(entries).toHaveLength(158);

    harness.click('level', { level: 'Глаголы + предлоги' });
    expect(harness.app.innerHTML).toContain('aria-label="Управляемые предлоги глаголов"');
    expect(harness.app.innerHTML).toContain('158 сочетаний');
    harness.click('verb-prepositions-open');

    expect(harness.app.innerHTML).toContain('ГЛАГОЛ + ПРЕДЛОГ');
    expect(harness.app.innerHTML).toContain(`${first.verb} ${first.preposition}`);
    expect(harness.app.innerHTML).toContain(`${first.preposition} + ${first.case}`);
    expect(first.examples.some((example) => harness.app.innerHTML.includes(example.de))).toBe(true);
    expect(harness.utterances[0]).toMatchObject({
      text: `${first.verb} ${first.preposition}`,
      lang: 'de-DE',
      rate: 1.25,
    });
    expect(harness.app.innerHTML).toMatch(/data-auto-control="auto" checked/);
    expect(harness.app.innerHTML).not.toContain('data-auto-control="forms"');

    harness.click('auto-toggle');
    expect(JSON.parse(
      harness.getStored('wort-fuer-wort-verb-prepositions-settings-v1') || '{}',
    ).autoEnabled).toBe(false);
    expect(harness.getStored('wort-fuer-wort-words-settings-v1')).toBeNull();

    const waitIndex = entries.findIndex((entry) => entry.id === 'warten-auf');
    harness.search('warten');
    expect(harness.searchResults).toContain('warten auf');
    expect(harness.searchResults).toContain(`data-index="${waitIndex}"`);
    harness.click('words-search-open', {
      index: String(waitIndex),
      deck: 'verb-prepositions',
    });
    expect(harness.app.innerHTML).toContain('warten auf');
    expect(harness.app.innerHTML).toContain(`${waitIndex + 1} / 158`);
    expect(harness.getStored('wort-fuer-wort-verb-prepositions-position-v1'))
      .toBe(String(waitIndex));
  });

  it('chooses a fresh random example when the verb-preposition trainer is opened again', () => {
    const exampleCount = 158;
    const randomValues = [
      ...Array(exampleCount).fill(0),
      ...Array(exampleCount).fill(0.99),
    ];
    const harness = createAutoHarness(true, {}, randomValues);
    const first = harness.verbPrepositionsData.entries[0];

    harness.click('level', { level: 'Глаголы + предлоги' });
    harness.click('verb-prepositions-open');
    expect(harness.app.innerHTML).toContain(first.examples[2].de);

    harness.click('words-home', { level: 'Глаголы + предлоги' });
    harness.click('verb-prepositions-open');
    expect(harness.app.innerHTML).toContain(first.examples[0].de);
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
    expect(harness.app.innerHTML).toMatch(/data-auto-control="auto" checked disabled/);
    harness.click('auto-next');
    expect(harness.app.innerHTML).toContain('2 / 24');
  });
});
