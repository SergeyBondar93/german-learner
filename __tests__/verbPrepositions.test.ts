import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from '@jest/globals';

interface VerbPrepositionEntry {
  id: string;
  verb: string;
  preposition: string;
  case: 'Akkusativ' | 'Dativ' | 'Genitiv';
  translation: string;
  examples: Array<{ de: string; ru: string }>;
}

const root = path.resolve(__dirname, '..');
const data = JSON.parse(
  readFileSync(path.join(root, 'src', 'verbPrepositions.json'), 'utf8'),
) as { schemaVersion: number; entries: VerbPrepositionEntry[] };

describe('German verb-preposition trainer data', () => {
  it('keeps unique combinations with three translated examples each', () => {
    expect(data.schemaVersion).toBe(1);
    expect(data.entries).toHaveLength(158);

    const ids = data.entries.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(data.entries.map((entry) => `${entry.verb}|${entry.preposition}`)).size)
      .toBe(data.entries.length);

    for (const entry of data.entries) {
      expect(entry.verb).toBeTruthy();
      expect(entry.preposition).toBeTruthy();
      expect(['Akkusativ', 'Dativ', 'Genitiv']).toContain(entry.case);
      expect(entry.translation).toBeTruthy();
      expect(entry.examples).toHaveLength(3);

      for (const example of entry.examples) {
        expect(example.de).toBeTruthy();
        expect(example.ru).toBeTruthy();
        expect(example.de).not.toMatch(/<[^>]+>/);
      }
    }
  });

  it('uses the expected cases for common contrasting verb patterns', () => {
    const entries = new Map(data.entries.map((entry) => [entry.id, entry]));
    expect(entries.get('warten-auf')?.case).toBe('Akkusativ');
    expect(entries.get('sich-freuen-auf')?.case).toBe('Akkusativ');
    expect(entries.get('arbeiten-an')?.case).toBe('Dativ');
    expect(entries.get('teilnehmen-an')?.case).toBe('Dativ');
    expect(entries.get('bestehen-auf')?.case).toBe('Dativ');
  });

  it('includes all patterns missing from the supplied reference list', () => {
    const expectedPatterns: Array<[string, string, 'Akkusativ' | 'Dativ']> = [
      ['sich aufregen', 'über', 'Akkusativ'],
      ['ausgeben', 'für', 'Akkusativ'],
      ['danken', 'für', 'Akkusativ'],
      ['sich erholen', 'von', 'Dativ'],
      ['erkennen', 'an', 'Dativ'],
      ['erschrecken', 'über', 'Akkusativ'],
      ['erzählen', 'über', 'Akkusativ'],
      ['gehen', 'um', 'Akkusativ'],
      ['halten', 'für', 'Akkusativ'],
      ['halten', 'von', 'Dativ'],
      ['sich handeln', 'um', 'Akkusativ'],
      ['helfen', 'bei', 'Dativ'],
      ['hindern', 'an', 'Dativ'],
      ['hören', 'von', 'Dativ'],
      ['klagen', 'über', 'Akkusativ'],
      ['kommen', 'zu', 'Dativ'],
      ['reden', 'von', 'Dativ'],
      ['sagen', 'über', 'Akkusativ'],
      ['schicken', 'an', 'Akkusativ'],
      ['schicken', 'zu', 'Dativ'],
      ['schimpfen', 'über', 'Akkusativ'],
      ['schmecken', 'nach', 'Dativ'],
      ['sich schützen', 'vor', 'Dativ'],
      ['sein', 'für', 'Akkusativ'],
      ['sein', 'gegen', 'Akkusativ'],
      ['sprechen', 'mit', 'Dativ'],
      ['sterben', 'an', 'Dativ'],
      ['sich treffen', 'zu', 'Dativ'],
      ['überreden', 'zu', 'Dativ'],
      ['sich verstehen', 'mit', 'Dativ'],
      ['verstehen', 'von', 'Dativ'],
      ['werden', 'zu', 'Dativ'],
      ['wissen', 'von', 'Dativ'],
      ['zuschauen', 'bei', 'Dativ'],
      ['zusehen', 'bei', 'Dativ'],
    ];
    const entries = new Map(
      data.entries.map((entry) => [`${entry.verb}|${entry.preposition}`, entry.case]),
    );

    for (const [verb, preposition, grammaticalCase] of expectedPatterns) {
      expect(entries.get(`${verb}|${preposition}`)).toBe(grammaticalCase);
    }
  });
});
