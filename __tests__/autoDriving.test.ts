import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from '@jest/globals';

interface AutoItem {
  id: string;
  de: string;
  ru: string;
  sentenceDe: string;
}

interface AutoSection {
  id: string;
  titleRu: string;
  titleDe: string;
  type: 'vocabulary' | 'phrase';
  items: AutoItem[];
}

interface AutoData {
  schemaVersion: number;
  sections: AutoSection[];
}

const autoData = JSON.parse(
  readFileSync(path.join(__dirname, '..', 'src', 'autoDriving.json'), 'utf8'),
) as AutoData;

const findItem = (id: string): AutoItem => {
  const item = autoData.sections.flatMap((section) => section.items)
    .find((entry) => entry.id === id);
  if (!item) throw new Error(`Missing Auto entry "${id}".`);
  return item;
};

describe('Auto study data', () => {
  it('has unique sections and translated entries in the expected format', () => {
    expect(autoData.schemaVersion).toBe(1);
    expect(autoData.sections).toHaveLength(9);
    expect(new Set(autoData.sections.map((section) => section.id)).size)
      .toBe(autoData.sections.length);

    const items = autoData.sections.flatMap((section) => section.items);
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
    expect(autoData.sections.some((section) => section.type === 'vocabulary')).toBe(true);
    expect(autoData.sections.some((section) => section.type === 'phrase')).toBe(true);
    for (const section of autoData.sections) {
      expect(section.titleRu.trim()).not.toBe('');
      expect(section.titleDe.trim()).not.toBe('');
      expect(section.items.length).toBeGreaterThan(0);
    }
    for (const item of items) {
      expect(item.de.trim()).not.toBe('');
      expect(item.ru.trim()).not.toBe('');
      expect(item.sentenceDe.trim()).not.toBe('');
      const vocabularyTerm = item.de.replace(/^(der|die|das)\s+/i, '');
      expect(item.sentenceDe).toContain(vocabularyTerm);
    }
  });

  it('includes exam directions and safe vehicle-check guidance', () => {
    expect(findItem('command-exit-highway').de).toContain('Ausfahrt');
    expect(findItem('command-second-roundabout-exit').ru).toContain('втором съезде');
    expect(findItem('answer-tread-depth-gauge').de).toContain('Profiltiefenmesser');
    expect(findItem('answer-tread-depth-legal').de).toContain('1,6 Millimeter');
    expect(findItem('warning-hot-coolant').de).toContain('niemals bei heißem Motor');
    expect(findItem('answer-coolant-level').ru).toContain('холодном двигателе');
  });
});
