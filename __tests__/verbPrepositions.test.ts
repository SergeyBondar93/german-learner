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
    expect(data.entries).toHaveLength(123);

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
});
