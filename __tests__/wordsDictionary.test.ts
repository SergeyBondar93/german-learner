import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from '@jest/globals';

interface WordEntry {
  word: string;
  sourceWord?: string;
  partOfSpeech: string;
  translations: string[];
  synonyms: Array<{ word: string; translation: string }>;
  example: { de: string; ru: string };
  participleI?: string;
  participleII?: string;
  plural?: string | null;
}

const root = path.resolve(__dirname, '..');
const dictionary = JSON.parse(
  readFileSync(path.join(root, 'wordsDescriptions.json'), 'utf8'),
) as { words: WordEntry[] };

const hasPart = (entry: WordEntry, part: string) => entry.partOfSpeech
  .split(/[\/,]/)
  .some((value) => value.trim() === part);

describe('Words dictionary', () => {
  it('retains the complete word pool and required learning fields', () => {
    expect(dictionary.words).toHaveLength(4260);

    for (const word of dictionary.words) {
      expect(word.word).toBeTruthy();
      expect(word.translations.length).toBeGreaterThan(0);
      expect(Array.isArray(word.synonyms)).toBe(true);
      expect(word.example.de).toBeTruthy();
      expect(word.example.ru).toBeTruthy();

      if (hasPart(word, 'verb')) {
        expect(word.participleI).toBeTruthy();
        expect(word.participleII).toBeTruthy();
      }

      if (hasPart(word, 'noun')) {
        expect('plural' in word).toBe(true);
      }
    }
  });

  it('marks separable verbs and keeps inflected forms out of unrelated parts of speech', () => {
    const absehen = dictionary.words.find((word) => word.sourceWord === 'absehen');
    const hinweisen = dictionary.words.find((word) => word.sourceWord === 'hinweisen');
    const geboren = dictionary.words.find((word) => word.word === 'geboren');
    const street = dictionary.words.find((word) => word.word === 'die Straße');
    const drueber = dictionary.words.find((word) => word.word === 'drüber');

    expect(absehen).toMatchObject({
      word: 'ab.sehen',
      participleI: 'absehend',
      participleII: 'abgesehen',
    });
    expect(hinweisen).toMatchObject({
      word: 'hin.weisen',
      participleI: 'hinweisend',
      participleII: 'hingewiesen',
    });
    expect(geboren).toMatchObject({
      participleI: 'gebärend',
      participleII: 'geboren',
    });
    expect(street?.plural).toBe('die Straßen');
    expect(drueber).toBeDefined();
    expect(drueber?.participleI).toBeUndefined();
    expect(drueber?.participleII).toBeUndefined();
  });
});
