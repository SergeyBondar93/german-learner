import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from '@jest/globals';

interface EnglishWord {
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
  pluralNote?: string;
}

const root = path.resolve(__dirname, '..');
const dictionary = JSON.parse(
  readFileSync(path.join(root, 'wordsDescriptions.json'), 'utf8'),
) as { schemaVersion: number; language: string; words: EnglishWord[] };
const phrasalVerbs = JSON.parse(
  readFileSync(path.join(root, 'phrasalVerbs.json'), 'utf8'),
) as string[];

const findWord = (word: string) => {
  const entry = dictionary.words.find((item) => item.word === word);
  if (!entry) throw new Error(`Missing English dictionary entry: ${word}`);
  return entry;
};

const hasPart = (entry: EnglishWord, part: string) => entry.partOfSpeech
  .split(/[\/,]/)
  .some((value) => value.trim() === part);

describe('Words EN dictionary', () => {
  it('keeps the complete word and phrasal-verb pool in one normalized list', () => {
    expect(dictionary).toMatchObject({ schemaVersion: 1, language: 'en' });
    expect(dictionary.words).toHaveLength(7094);
    expect(dictionary.words.filter((word) => word.entryType === 'phrasal verb')).toHaveLength(590);

    const words = new Set(dictionary.words.map((word) => word.word));
    expect(words.size).toBe(dictionary.words.length);
    expect(phrasalVerbs).toHaveLength(590);
    expect(phrasalVerbs.every((word) => words.has(word))).toBe(true);

    for (const word of dictionary.words) {
      expect(word.word).toBeTruthy();
      expect(word.translations.length).toBeGreaterThan(0);
      expect(Array.isArray(word.synonyms)).toBe(true);
      expect(word.example.en).toBeTruthy();
      expect(word.example.ru).toBeTruthy();
      expect(word.example.en).not.toMatch(/<[^>]+>/);

      if (hasPart(word, 'verb')) {
        expect(word.pastForm || word.pastSimple).toBeTruthy();
        if (word.pastSimple) expect(word.pastParticiple).toBeTruthy();
      }

      if (hasPart(word, 'noun')) {
        expect('plural' in word).toBe(true);
        if (word.plural === null) expect(word.pluralNote).toBeTruthy();
      }
    }
  });

  it('includes irregular forms, regular past forms, phrasal forms, noun plurals, and synonyms', () => {
    expect(findWord('go')).toMatchObject({
      pastSimple: 'went',
      pastParticiple: 'gone',
      synonyms: expect.arrayContaining([
        expect.objectContaining({ word: 'move', translation: 'двигаться' }),
      ]),
    });
    expect(findWord('give up')).toMatchObject({
      entryType: 'phrasal verb',
      pastSimple: 'gave up',
      pastParticiple: 'given up',
    });
    expect(findWord('can')).toMatchObject({
      partOfSpeech: 'modal verb',
      pastForm: 'could',
    });
    expect(findWord('act as')).toMatchObject({
      entryType: 'phrasal verb',
      pastForm: 'acted as',
    });
    expect(findWord('house').plural).toBe('houses');
    expect(findWord('child').plural).toBe('children');
    expect(findWord('information')).toMatchObject({
      plural: null,
      pluralNote: 'обычно не употребляется во множественном числе',
    });
  });
});
