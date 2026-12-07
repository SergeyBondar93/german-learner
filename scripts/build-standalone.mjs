import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const autoDrivingData = JSON.parse(
  readFileSync(path.join(root, 'src', 'autoDriving.json'), 'utf8'),
);
const verbPrepositionsData = JSON.parse(
  readFileSync(path.join(root, 'src', 'verbPrepositions.json'), 'utf8'),
);
const wordsDeDictionary = JSON.parse(
  readFileSync(path.join(root, 'words-de.json'), 'utf8'),
);
const wordsEnDictionary = JSON.parse(
  readFileSync(path.join(root, 'words-en.json'), 'utf8'),
);

function validateAutoDrivingData(data) {
  if (
    !data ||
    data.schemaVersion !== 1 ||
    !Array.isArray(data.sections) ||
    data.sections.length === 0
  ) {
    throw new Error('Auto data must have schemaVersion 1 and at least one section.');
  }

  const sectionIds = new Set();
  const itemIds = new Set();
  for (const section of data.sections) {
    if (
      !section ||
      typeof section.id !== 'string' ||
      !section.id ||
      sectionIds.has(section.id) ||
      typeof section.titleRu !== 'string' ||
      !section.titleRu ||
      typeof section.titleDe !== 'string' ||
      !section.titleDe ||
      !['vocabulary', 'phrase'].includes(section.type) ||
      !Array.isArray(section.items) ||
      section.items.length === 0
    ) {
      throw new Error('Auto data contains an invalid section.');
    }
    sectionIds.add(section.id);

    for (const item of section.items) {
      if (
        !item ||
        typeof item.id !== 'string' ||
        !item.id ||
        itemIds.has(item.id) ||
        typeof item.de !== 'string' ||
        !item.de.trim() ||
        typeof item.ru !== 'string' ||
        !item.ru.trim() ||
        typeof item.sentenceDe !== 'string' ||
        !item.sentenceDe.trim()
      ) {
        throw new Error(`${section.id}: Auto data contains an invalid or duplicate item.`);
      }
      itemIds.add(item.id);
    }
  }
}

validateAutoDrivingData(autoDrivingData);

function validateVerbPrepositionsData(data) {
  if (
    !data ||
    data.schemaVersion !== 1 ||
    !Array.isArray(data.entries) ||
    data.entries.length === 0
  ) {
    throw new Error('Verb-preposition data must have schemaVersion 1 and at least one entry.');
  }

  const entryIds = new Set();
  for (const entry of data.entries) {
    if (
      !entry ||
      typeof entry.id !== 'string' ||
      !entry.id ||
      entryIds.has(entry.id) ||
      typeof entry.verb !== 'string' ||
      !entry.verb.trim() ||
      typeof entry.preposition !== 'string' ||
      !entry.preposition.trim() ||
      !['Akkusativ', 'Dativ', 'Genitiv'].includes(entry.case) ||
      typeof entry.translation !== 'string' ||
      !entry.translation.trim() ||
      !Array.isArray(entry.examples) ||
      entry.examples.length !== 3 ||
      entry.examples.some((example) =>
        !example ||
        typeof example.de !== 'string' ||
        !example.de.trim() ||
        typeof example.ru !== 'string' ||
        !example.ru.trim()
      )
    ) {
      throw new Error(`Verb-preposition data contains an invalid entry: ${entry?.id || 'unknown'}.`);
    }
    entryIds.add(entry.id);
  }
}

validateVerbPrepositionsData(verbPrepositionsData);

function validateWordsDeDictionary(data) {
  if (!data || !Array.isArray(data.words) || data.words.length !== 4260) {
    throw new Error('Words DE dictionary must contain all 4260 entries.');
  }

  for (const word of data.words) {
    const parts = String(word?.partOfSpeech || '').split(/[\/,]/).map((part) => part.trim());
    if (
      !word ||
      typeof word.word !== 'string' ||
      !word.word.trim() ||
      !Array.isArray(word.translations) ||
      !word.translations.length ||
      !Array.isArray(word.synonyms) ||
      !word.example ||
      typeof word.example.de !== 'string' ||
      !word.example.de.trim() ||
      typeof word.example.ru !== 'string' ||
      !word.example.ru.trim() ||
      (parts.includes('verb') &&
        (typeof word.participleI !== 'string' || typeof word.participleII !== 'string')) ||
      (parts.includes('noun') && !Object.hasOwn(word, 'plural'))
    ) {
      throw new Error(`Words DE dictionary contains an invalid entry: ${word?.word || 'unknown word'}.`);
    }
  }
}

function validateWordsEnDictionary(data) {
  if (
    data?.schemaVersion !== 1 ||
    data.language !== 'en' ||
    !Array.isArray(data.words) ||
    data.words.length !== 7094
  ) {
    throw new Error('Words EN dictionary must contain all 7094 entries in schema version 1.');
  }

  const words = new Set();
  let phrasalVerbCount = 0;
  for (const word of data.words) {
    const parts = String(word?.partOfSpeech || '').split(/[\/,]/).map((part) => part.trim());
    if (
      !word ||
      typeof word.word !== 'string' ||
      !word.word.trim() ||
      words.has(word.word) ||
      !Array.isArray(word.translations) ||
      !word.translations.length ||
      !Array.isArray(word.synonyms) ||
      !word.example ||
      typeof word.example.en !== 'string' ||
      !word.example.en.trim() ||
      typeof word.example.ru !== 'string' ||
      !word.example.ru.trim() ||
      (parts.includes('verb') &&
        !(typeof word.pastForm === 'string' ||
          (typeof word.pastSimple === 'string' && typeof word.pastParticiple === 'string'))) ||
      (parts.includes('noun') && !Object.hasOwn(word, 'plural'))
    ) {
      throw new Error(`Words EN dictionary contains an invalid entry: ${word?.word || 'unknown word'}.`);
    }
    words.add(word.word);
    if (word.entryType === 'phrasal verb') phrasalVerbCount += 1;
  }
  if (phrasalVerbCount !== 590) {
    throw new Error(`Words EN dictionary must contain all 590 phrasal verbs, found ${phrasalVerbCount}.`);
  }
}

validateWordsDeDictionary(wordsDeDictionary);
validateWordsEnDictionary(wordsEnDictionary);

function loadTypeScriptModule(filePath, imports = {}) {
  const source = ts.transpileModule(
    readFileSync(filePath, 'utf8'),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
      },
    },
  ).outputText;
  const module = { exports: {} };
  const resolveImport = (name) => {
    if (Object.hasOwn(imports, name)) {
      return imports[name];
    }
    throw new Error(`Unexpected import "${name}" in ${filePath}.`);
  };
  new Function('require', 'module', 'exports', source)(
    resolveImport,
    module,
    module.exports,
  );
  return module.exports;
}

const trainer = loadTypeScriptModule(path.join(root, 'src', 'trainer.ts'));
const speechMatching = loadTypeScriptModule(path.join(root, 'src', 'speechMatching.ts'));
const progress = loadTypeScriptModule(path.join(root, 'src', 'progress.ts'));
const content = loadTypeScriptModule(
  path.join(root, 'src', 'content.ts'),
  { './trainer': trainer },
);
const b1AdditionalExercises = loadTypeScriptModule(
  path.join(root, 'src', 'b1AdditionalExercises.ts'),
);
const b1NDeklinationAdditions = loadTypeScriptModule(
  path.join(root, 'src', 'b1NDeklinationAdditions.ts'),
);
const b1SatzstellungAdditions = loadTypeScriptModule(
  path.join(root, 'src', 'b1SatzstellungAdditions.ts'),
);
const b2AdditionalExercises = loadTypeScriptModule(
  path.join(root, 'src', 'b2AdditionalExercises.ts'),
);
const b2SatzverbindungenAdditions = loadTypeScriptModule(
  path.join(root, 'src', 'b2SatzverbindungenAdditions.ts'),
);
const authoredPools = loadTypeScriptModule(
  path.join(root, 'src', 'authoredExercisePools.ts'),
  {
    './b1AdditionalExercises': b1AdditionalExercises,
    './b1NDeklinationAdditions': b1NDeklinationAdditions,
    './b1SatzstellungAdditions': b1SatzstellungAdditions,
    './b2AdditionalExercises': b2AdditionalExercises,
    './b2SatzverbindungenAdditions': b2SatzverbindungenAdditions,
  },
);
const pronouns = loadTypeScriptModule(
  path.join(root, 'src', 'pronounExercises.ts'),
  { './trainer': trainer },
);
function standaloneFunction(fn) {
  return fn.toString().replace(/\bexports\.([A-Za-z_$][\w$]*)/g, '$1');
}

const speechMatchingSource = [
  `const matchSpokenWords = ${speechMatching.matchSpokenWords.toString()};`,
  `const matchSpeechAlternatives = ${speechMatching.matchSpeechAlternatives.toString()};`,
].join('\n');
const progressStoreSource = `const createProgressStore = ${progress.createProgressStore.toString()};`;
const answerMatchingSource = [
  `const ARTICLE_ALTERNATIVES = ${JSON.stringify(trainer.ARTICLE_ALTERNATIVES)};`,
  `const DATIVE_ARTICLES = new Set(${JSON.stringify([...trainer.DATIVE_ARTICLES])});`,
  `const ACCUSATIVE_ARTICLES = new Set(${JSON.stringify([...trainer.ACCUSATIVE_ARTICLES])});`,
  `const DITRANSITIVE_VERBS = new Set(${JSON.stringify([...trainer.DITRANSITIVE_VERBS])});`,
  `const ARTICLE_WORDS = new Set(${JSON.stringify([...trainer.ARTICLE_WORDS])});`,
  `const ARTICLELESS_PLURALS = new Set(${JSON.stringify([...trainer.ARTICLELESS_PLURALS])});`,
  `const ARTICLELESS_MASS_NOUNS = new Set(${JSON.stringify([...trainer.ARTICLELESS_MASS_NOUNS])});`,
  `const getOptionalArticleIndexes = ${standaloneFunction(trainer.getOptionalArticleIndexes)};`,
  `const getDativeAccusativeReordering = ${standaloneFunction(trainer.getDativeAccusativeReordering)};`,
  `const answersMatch = ${standaloneFunction(trainer.answersMatch)};`,
].join('\n');
if (/\bexports\./.test(answerMatchingSource)) {
  throw new Error('Answer-matching functions must not reference CommonJS exports in the standalone page.');
}

if (content.TOPICS.length !== 28) {
  throw new Error(`Expected 28 topics, found ${content.TOPICS.length}.`);
}
for (const topic of content.TOPICS) {
  if (topic.exercises.length !== 15) {
    throw new Error(`${topic.title} should contain 15 exercises.`);
  }
}

const EXERCISE_POOL_SIZE_BY_LEVEL = { A2: 50, B1: 100, B2: 100 };
const SESSION_EXERCISE_COUNT = 15;
const FRONTED_CONTEXTS = [
  { ru: 'Сегодня', de: 'Heute', temporal: true },
  { ru: 'На этой неделе', de: 'Diese Woche', temporal: true },
  { ru: 'В понедельник', de: 'Am Montag', temporal: true },
  { ru: 'Позже', de: 'Später', temporal: true },
  { ru: 'В этом случае', de: 'In diesem Fall' },
  { ru: 'В этой ситуации', de: 'In dieser Situation' },
  { ru: 'В повседневной жизни', de: 'Im Alltag' },
  { ru: 'Здесь', de: 'Hier' },
  { ru: 'Там', de: 'Dort' },
];
const GERMAN_SUBJECTS = [
  ['Die neuen Mitarbeiter', 'die neuen Mitarbeiter'],
  ['Alle Unterlagen', 'alle Unterlagen'],
  ['Die Fahrgäste', 'die Fahrgäste'],
  ['Die Verhandlungen', 'die Verhandlungen'],
  ['Die Nachbarn', 'die Nachbarn'],
  ['Die Kollegen', 'die Kollegen'],
  ['Die Mitarbeiter', 'die Mitarbeiter'],
  ['Der Verdächtige', 'der Verdächtige'],
  ['Der Vorstellungstermin', 'der Vorstellungstermin'],
  ['Der Kellner', 'der Kellner'],
  ['Der Minister', 'der Minister'],
  ['Der Direktor', 'der Direktor'],
  ['Der Sprecher', 'der Sprecher'],
  ['Der Leiter', 'der Leiter'],
  ['Der Nachbar', 'der Nachbar'],
  ['Der Fahrgast', 'der Fahrgast'],
  ['Der Mechaniker', 'der Mechaniker'],
  ['Der Patient', 'der Patient'],
  ['Der Student', 'der Student'],
  ['Der Mann', 'der Mann'],
  ['Der Kunde', 'der Kunde'],
  ['Der Bus', 'der Bus'],
  ['Der Zug', 'der Zug'],
  ['Der Arzt', 'der Arzt'],
  ['Der Chef', 'der Chef'],
  ['Die Kollegin', 'die Kollegin'],
  ['Die Frau', 'die Frau'],
  ['Das Mädchen', 'das Mädchen'],
  ['Die Wohnung', 'die Wohnung'],
  ['Die Polizei', 'die Polizei'],
  ['Die Zeitung', 'die Zeitung'],
  ['Die Zeugin', 'die Zeugin'],
  ['Die Firma', 'die Firma'],
  ['Die Straße', 'die Straße'],
  ['Die Rechnung', 'die Rechnung'],
  ['Die Lieferung', 'die Lieferung'],
  ['Die Bestellung', 'die Bestellung'],
  ['Die Brücke', 'die Brücke'],
  ['Die Schlüssel', 'die Schlüssel'],
  ['Die Gäste', 'die Gäste'],
  ['Die Kinder', 'die Kinder'],
  ['Die Dokumente', 'die Dokumente'],
  ['Das Unternehmen', 'das Unternehmen'],
  ['Das Gebäude', 'das Gebäude'],
  ['Das Paket', 'das Paket'],
  ['Das Fenster', 'das Fenster'],
  ['Das Fahrrad', 'das Fahrrad'],
  ['Das Geschäft', 'das Geschäft'],
  ['Das Essen', 'das Essen'],
  ['Das Formular', 'das Formular'],
  ['Das Angebot', 'das Angebot'],
  ['Das Problem', 'das Problem'],
  ['Das Team', 'das Team'],
  ['Das', 'das'],
  ['Mein Bruder', 'mein Bruder'],
  ['Meine Schwester', 'meine Schwester'],
  ['Meine Freundin', 'meine Freundin'],
  ['Ich', 'ich'],
  ['Wir', 'wir'],
  ['Du', 'du'],
  ['Er', 'er'],
  ['Sie', 'sie'],
  ['Man', 'man'],
  ['Maria', 'Maria'],
  ['Anna', 'Anna'],
];
const FRONTED_GERMAN_PHRASES = [
  'Mir',
  'Hier',
  'Dort',
  'Vor der Reise',
  'Nach der Anmeldung',
  'Während der Reparatur',
  'Wegen der Verspätung',
  'Nach der Besprechung',
  'Vor dem Vorstellungsgespräch',
  'Nach dem Umzug',
  'Dank der rechtzeitigen Reparatur',
  'Während des Wartens',
  'Nach der Ankunft',
  'Vor der Eröffnung',
  'Trotz der Absage des Fluges',
  'Beim Ausfüllen des Formulars',
  'Nach der Kündigung',
  'Aufgrund des Stromausfalls',
];
const FINITE_FIRST_QUESTION =
  /^(Haben|Hast|Hat|Bin|Bist|Ist|Sind|Seid|Kann|Kannst|Können|Könnt|Darf|Darfst|Dürfen|Muss|Musst|Müssen|Soll|Sollst|Sollen|Würde|Würdest|Würden|Hätte|Hättest|Hätten|Könnte|Könntest|Könnten|Möchte|Möchtest|Möchten|Gehen|Geht|Geh|Kommen|Kommt|Komm|Rufen|Ruf|Schicken|Schick|Sagen|Sag|Prüfen|Prüf)\s+([A-ZÄÖÜ][a-zäöüß]+)\b/;
const SUBJECTLESS_PROMPT_START =
  /^(?:obwohl|wenn|als|weil|dass|je\b|sofern|falls|чем\b|хотя\b|если\b|когда\b|поскольку\b|перед\b|после\b|во время\b|из-за\b|несмотря\b|по словам\b|где\b|вот\b)/i;
const TIME_WORDS =
  /\b(?:heute|gestern|morgen|später|früh|abends|morgens|wochenende|montag|freitag|woche|heute abend|heute morgen)\b|сегодня|вчера|завтра|позже|утром|вечером|выходных|понедельник|пятницу|неделе/i;
const RUSSIAN_PROPER_NAMES = new Set(['мария', 'анна', 'макс', 'иван', 'олег']);

function lowerFirst(value) {
  const firstCharacter = Array.from(value)[0];
  return firstCharacter.toLocaleLowerCase('de-DE') + value.slice(firstCharacter.length);
}

function lowerFirstRussian(value) {
  const firstWord = value.match(/^[\p{L}Ёё-]+/u)?.[0];
  if (firstWord && RUSSIAN_PROPER_NAMES.has(firstWord.toLocaleLowerCase('ru-RU'))) {
    return value;
  }
  const firstCharacter = Array.from(value)[0];
  return firstCharacter.toLocaleLowerCase('ru-RU') + value.slice(firstCharacter.length);
}

function contextVariants(exercise) {
  const variants = [];
  const seen = new Set([`${exercise.prompt}\u0000${exercise.answer}`]);
  const answerWords = exercise.answer.trim().split(/\s+/);

  function addVariant(prompt, answer, idSuffix) {
    if (
      prompt === exercise.prompt ||
      answer === exercise.answer ||
      prompt.trim().split(/\s+/).length > 12 ||
      answer.trim().split(/\s+/).length > 12
    ) {
      return;
    }
    const key = `${prompt}\u0000${answer}`;
    if (seen.has(key)) return;
    seen.add(key);
    variants.push({
      id: `${exercise.id}-${idSuffix}`,
      prompt,
      answer,
    });
  }

  if (!SUBJECTLESS_PROMPT_START.test(exercise.prompt) && !TIME_WORDS.test(exercise.prompt + ' ' + exercise.answer)) {
    const germanSubject = GERMAN_SUBJECTS.find(([phrase]) =>
      exercise.answer.toLocaleLowerCase('de-DE').startsWith(`${phrase.toLocaleLowerCase('de-DE')} `),
    );
    if (germanSubject) {
      const subjectWords = germanSubject[0].split(/\s+/);
      const predicate = answerWords.slice(subjectWords.length);
      if (predicate.length > 0) {
        const finiteVerb = predicate[0].replace(/,$/, '');
        const commaAfterVerb = predicate[0].endsWith(',');
        const predicateTail = predicate.slice(1).join(' ');
        for (const [index, context] of FRONTED_CONTEXTS.entries()) {
          if (context.temporal && TIME_WORDS.test(`${exercise.prompt} ${exercise.answer}`)) continue;
          const prompt = `${context.ru} ${lowerFirstRussian(exercise.prompt)}`;
          const answer = `${context.de} ${finiteVerb} ${germanSubject[1]}${commaAfterVerb ? ',' : ''}${predicateTail ? ` ${predicateTail}` : ''}`;
          addVariant(prompt, answer, `context-${index + 1}`);
        }
      }
    }
  }

  const finiteFirst = exercise.answer.match(FINITE_FIRST_QUESTION);
  if (finiteFirst) {
    const finiteVerb = finiteFirst[1];
    const subject = finiteFirst[2];
    const remainder = exercise.answer.slice(finiteFirst[0].length);
    for (const [index, context] of FRONTED_CONTEXTS.entries()) {
      if (context.temporal && TIME_WORDS.test(`${exercise.prompt} ${exercise.answer}`)) continue;
      addVariant(
        `${context.ru} ${lowerFirstRussian(exercise.prompt)}`,
        `${context.de} ${lowerFirst(finiteVerb)} ${subject}${remainder}`,
        `question-${index + 1}`,
      );
    }
  }

  for (const phrase of FRONTED_GERMAN_PHRASES) {
    if (!exercise.answer.startsWith(`${phrase} `)) continue;
    const tail = exercise.answer.slice(phrase.length + 1).split(/\s+/);
    if (tail.length < 2) continue;
    const finiteVerb = tail[0].replace(/,$/, '');
    const commaAfterVerb = tail[0].endsWith(',');
    const rest = tail.slice(1).join(' ');
    const formalSubject = rest.match(/^(Sie|du|ihr|wir|er|sie|man)\b/);
    for (const [index, context] of FRONTED_CONTEXTS.entries()) {
      if (context.temporal && TIME_WORDS.test(`${exercise.prompt} ${exercise.answer}`)) continue;
      const prompt = `${context.ru} ${lowerFirstRussian(exercise.prompt)}`;
      const answer = formalSubject
        ? `${context.de} ${finiteVerb} ${formalSubject[1]} ${lowerFirst(phrase)}${rest.slice(formalSubject[0].length)}`
        : `${context.de} ${finiteVerb}${commaAfterVerb ? ',' : ''} ${lowerFirst(phrase)} ${rest}`;
      addVariant(prompt, answer, `fronted-${index + 1}`);
    }
  }

  return variants;
}

function shuffle(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function buildExercisePool(topic) {
  const additions = authoredPools.AUTHORED_EXERCISE_POOLS[topic.id];
  const expectedPoolSize = EXERCISE_POOL_SIZE_BY_LEVEL[topic.level];
  if (!additions || additions.length !== expectedPoolSize - topic.exercises.length) {
    throw new Error(
      `${topic.id}: expected ${expectedPoolSize - topic.exercises.length} authored additions.`,
    );
  }
  const distractorBank = topic.exercises.flatMap((exercise) => exercise.options);
  const pool = [
    ...topic.exercises,
    ...additions.map(([prompt, answer], index) => ({
      id: `${topic.id}-authored-${index + 1}`,
      prompt,
      answer,
      options: trainer.createOptions(answer, distractorBank, index),
    })),
  ];
  const knownSentences = new Set();
  for (const exercise of pool) {
    const key = `${exercise.prompt}\u0000${exercise.answer}`;
    if (knownSentences.has(key)) {
      throw new Error(`${topic.id}/${exercise.id}: duplicate authored exercise.`);
    }
    knownSentences.add(key);
  }
  const result = {
    ...topic,
    exercises: pool,
  };
  const exerciseIds = new Set(result.exercises.map((exercise) => exercise.id));
  if (exerciseIds.size !== expectedPoolSize) {
    throw new Error(`${topic.id}: expected ${expectedPoolSize} unique exercise ids.`);
  }
  for (const exercise of result.exercises) {
    const wordCount = trainer.tokenize(exercise.answer).length;
    const distractorCount = Math.max(2, Math.floor(wordCount * 0.3));
    if (
      exercise.options.length !== wordCount + distractorCount ||
      trainer.tokenize(exercise.prompt).length < 4 ||
      trainer.tokenize(exercise.prompt).length > 12 ||
      wordCount < 4 ||
      wordCount > 12
    ) {
      throw new Error(`${topic.id}/${exercise.id}: invalid prompt or word bank.`);
    }
  }
  const promptSet = new Set(result.exercises.map(({ prompt }) => prompt));
  if (promptSet.size !== expectedPoolSize) {
    throw new Error(`${topic.id}: Russian prompts must be unique.`);
  }
  return result;
}

const exerciseTopics = content.TOPICS.map(buildExercisePool);
pronouns.validatePronounExercises();
for (const exercise of pronouns.PRONOUN_EXERCISES) {
  const wordCount = trainer.tokenize(exercise.answer).length;
  const distractorCount = Math.max(2, Math.floor(wordCount * 0.3));
  if (
    exercise.options.length !== wordCount + distractorCount ||
    trainer.tokenize(exercise.prompt).length < 4 ||
    trainer.tokenize(exercise.prompt).length > 12 ||
    wordCount < 4 ||
    wordCount > 12
  ) {
    throw new Error(`personal-pronouns/${exercise.id}: invalid prompt or word bank.`);
  }
}
const pronounTopic = {
  ...pronouns.PRONOUNS_TOPIC,
  exercises: pronouns.PRONOUN_EXERCISES,
};
const topicData = JSON.stringify([...exerciseTopics, pronounTopic]).replace(/</g, '\\u003c');
const autoData = JSON.stringify(autoDrivingData).replace(/</g, '\\u003c');
const verbPrepositionsDataJson = JSON.stringify(verbPrepositionsData).replace(/</g, '\\u003c');
const wordsDeData = JSON.stringify(wordsDeDictionary).replace(/</g, '\\u003c');
const wordsEnData = JSON.stringify(wordsEnDictionary).replace(/</g, '\\u003c');
const output = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#f5f7fb">
  <meta name="description" content="Мобильный веб-тренажёр немецкой грамматики A2–B2 с объяснениями на русском.">
  <title>Wort für Wort — немецкий по шагам</title>
  <style>
    :root {
      color-scheme: light;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #182230;
      background: #f5f7fb;
      font-synthesis: none;
      text-rendering: optimizeLegibility;
      -webkit-text-size-adjust: 100%;
      --ink: #182230;
      --muted: #667085;
      --accent: #3657d6;
      --accent-light: #e8edff;
      --border: #dde3ee;
      --surface: #fff;
    }
    * { box-sizing: border-box; }
    body { margin: 0; min-width: 320px; min-height: 100vh; }
    button, a { font: inherit; }
    button { color: inherit; }
    .page { width: min(100% - 32px, 720px); margin: 0 auto; padding: 0 0 calc(32px + env(safe-area-inset-bottom)); }
    .page.lesson-page { padding-bottom: calc(190px + env(safe-area-inset-bottom)); }
    .header { position: relative; z-index: 20; padding: calc(16px + env(safe-area-inset-top)) 0 18px; border-bottom: 1px solid var(--border); }
    .brand { margin: 0; font-size: 17px; font-weight: 800; letter-spacing: .3px; }
    .caption { margin: 3px 0 0; color: var(--muted); font-size: 12px; }
    .app-search { position: relative; margin-top: 12px; }
    .app-search input { width: 100%; min-height: 44px; padding: 0 13px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); color: var(--ink); font: inherit; }
    .auto-search-results { position: absolute; top: calc(100% + 6px); right: 0; left: 0; z-index: 30; max-height: 45vh; overflow-y: auto; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); box-shadow: 0 8px 24px rgba(20, 33, 61, .14); }
    .auto-search-results:empty { display: none; }
    .search-result-summary { margin: 0; padding: 9px 12px; color: var(--muted); font-size: 12px; }
    .auto-search-result { display: block; width: 100%; padding: 10px 12px; border: 0; border-top: 1px solid var(--border); background: var(--surface); text-align: left; cursor: pointer; }
    .auto-search-result:active { background: #f5f7fb; }
    .search-result-de { display: block; font-size: 14px; font-weight: 750; }
    .search-result-ru, .search-result-sentence, .search-result-section { display: block; margin-top: 3px; color: var(--muted); font-size: 12px; line-height: 1.4; }
    .intro { padding: 28px 0 8px; }
    .eyebrow, .label { margin: 0 0 8px; color: var(--accent); font-size: 11px; font-weight: 800; letter-spacing: 1.1px; }
    h1 { margin: 0 0 8px; font-size: clamp(26px, 7vw, 32px); line-height: 1.18; letter-spacing: -.5px; }
    .body-copy { margin: 0; color: var(--muted); font-size: 15px; line-height: 1.55; }
    .level-tabs { display: flex; flex-wrap: wrap; gap: 8px; padding: 16px 0 4px; }
    .level-tabs::-webkit-scrollbar { display: none; }
    .tab { min-width: 62px; min-height: 44px; padding: 0 16px; border: 1px solid var(--border); border-radius: 24px; background: var(--surface); color: var(--muted); font-weight: 800; cursor: pointer; }
    .tab[aria-pressed="true"] { border-color: var(--accent); background: var(--accent); color: #fff; }
    .level-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin: 18px 0 10px; }
    .level-heading h2 { margin: 0; font-size: 20px; }
    .level-heading span, .topic-meta { color: var(--muted); font-size: 12px; }
    .topic-card, .info-card, .exercise-card { border: 1px solid var(--border); border-radius: 16px; background: var(--surface); }
    .topic-card { display: block; width: 100%; margin: 0 0 10px; padding: 12px; text-align: left; cursor: pointer; transition: border-color .15s, transform .15s; }
    .auto-topic-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; margin-bottom: 10px; }
    .auto-topic-row .topic-card { margin: 0; }
    .topic-list-button { display: flex; width: 40px; height: 40px; align-items: center; justify-content: center; padding: 8px; border: 1px solid var(--border); border-radius: 50%; background: var(--surface); color: var(--accent); cursor: pointer; touch-action: manipulation; }
    .topic-list-button svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; stroke-width: 1.8; }
    .topic-list-button:active { transform: scale(.985); }
    .topic-card:active, .word:active, .button:active, .tab:active { transform: scale(.985); }
    .topic-card:hover { border-color: #b8c6ff; }
    .topic-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
    .topic-number { color: var(--accent); font-size: 12px; font-weight: 800; }
    .topic-meta { padding: 5px 9px; border-radius: 20px; background: #f5f7fb; }
    .topic-title { display: block; margin-bottom: 5px; font-size: 17px; font-weight: 750; line-height: 1.35; }
    .topic-summary { display: block; color: var(--muted); font-size: 13px; line-height: 1.5; }
    .topic-rounds { display: block; margin-top: 7px; color: var(--accent); font-size: 12px; font-weight: 700; }
    .clear-progress { display: flex; width: 100%; min-height: 48px; align-items: center; justify-content: center; margin: 20px 0 0; padding: 10px 16px; border: 1px solid #f1c7c5; border-radius: 12px; background: #fff; color: #b42318; font-size: 14px; font-weight: 750; cursor: pointer; touch-action: manipulation; }
    .clear-progress:active { transform: scale(.985); }
    .back { min-height: 44px; margin: 8px 0 6px -10px; padding: 0 10px; border: 0; background: transparent; color: var(--accent); font-weight: 750; cursor: pointer; }
    .lesson-heading { padding: 4px 0 16px; }
    .lesson-heading h1 { font-size: clamp(25px, 6vw, 30px); }
    .lesson-heading .body-copy { white-space: pre-line; }
    .info-card { padding: 16px; }
    .label { color: var(--muted); margin-bottom: 9px; }
    .example { margin: 0 0 6px; font-size: 15px; line-height: 1.55; overflow-wrap: anywhere; }
    .grammar-tables { display: grid; gap: 14px; margin-top: 18px; }
    .grammar-table-scroll { max-width: 100%; overflow-x: auto; overscroll-behavior-x: contain; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); -webkit-overflow-scrolling: touch; }
    .grammar-table { width: 100%; min-width: 560px; table-layout: fixed; border-collapse: collapse; font-size: 13px; line-height: 1.45; }
    .grammar-table caption { padding: 10px 12px; color: var(--ink); font-size: 13px; font-weight: 750; text-align: left; }
    .grammar-table th, .grammar-table td { min-width: 100px; padding: 9px 11px; border-top: 1px solid var(--border); text-align: left; vertical-align: top; overflow-wrap: anywhere; }
    .grammar-table th:first-child, .grammar-table td:first-child { width: 30vw; min-width: 0; max-width: 30vw; }
    .grammar-table th { background: #f5f7fb; font-weight: 750; }
    .grammar-table th:first-child, .grammar-table td:first-child { position: sticky; left: 0; z-index: 1; background: var(--surface); box-shadow: 1px 0 var(--border); }
    .grammar-table th:first-child { z-index: 2; background: #f5f7fb; }
    .tip { margin-top: 13px; padding: 12px; border-radius: 12px; background: var(--accent-light); }
    .tip strong { display: block; margin-bottom: 4px; color: var(--accent); font-size: 12px; }
    .tip p { margin: 0; font-size: 13px; line-height: 1.5; }
    .reference { display: inline-block; margin-top: 12px; color: var(--accent); font-size: 13px; line-height: 1.5; }
    .trainer-heading { display: flex; justify-content: space-between; align-items: end; gap: 12px; margin: 24px 0 9px; }
    .trainer-heading .label { margin-bottom: 5px; }
    .trainer-heading h2 { margin: 0; font-size: 20px; }
    .progress-text { color: var(--muted); font-size: 12px; font-weight: 750; white-space: nowrap; }
    .progress-track { height: 5px; margin-bottom: 12px; overflow: hidden; border-radius: 10px; background: var(--border); }
    .progress-fill { height: 100%; border-radius: inherit; background: var(--accent); transition: width .2s ease; }
    .exercise-card { padding: 16px; }
    .prompt-label { margin: 0 0 6px; color: var(--muted); font-size: 12px; }
    .prompt { margin: 0; font-size: 20px; font-weight: 750; line-height: 1.45; overflow-wrap: anywhere; }
    .answer-area { display: flex; min-height: 72px; align-items: center; margin: 16px 0; padding: 10px; border: 1px dashed var(--border); border-radius: 12px; }
    .placeholder { width: 100%; color: var(--muted); font-size: 12px; line-height: 1.5; text-align: center; }
    .words { display: flex; flex-wrap: wrap; gap: 8px; }
    .answer-area .words { display: block; width: 100%; line-height: 1.9; }
    .word { min-height: 42px; padding: 8px 12px; border: 1px solid var(--border); border-radius: 24px; background: #f5f7fb; font-size: 14px; font-weight: 650; cursor: pointer; touch-action: manipulation; }
    .speech-controls { display: grid; width: min(100%, 688px); grid-template-columns: 80% minmax(0, 1fr); gap: 7px 8px; }
    .speech-button { width: 100%; }
    .play-answer-button { width: 100%; padding: 0 8px; font-size: 20px; }
    .speech-status { width: min(100%, 688px); min-height: 18px; margin: 0; color: var(--muted); font-size: 12px; line-height: 1.5; }
    .word.selected { border-color: #b8c6ff; background: var(--accent-light); color: var(--accent); font-weight: 750; }
    .word:disabled { opacity: .35; cursor: default; transform: none; }
    .answer-word { display: inline; min-height: 0; margin: 0; padding: 0; border: 0; border-radius: 0; background: transparent; color: var(--accent); font-size: 16px; font-weight: 650; line-height: inherit; cursor: pointer; touch-action: manipulation; }
    .answer-word:disabled { color: var(--ink); cursor: default; }
    .feedback { margin-top: 15px; padding: 12px; border-radius: 12px; }
    .feedback.correct { background: #e7f6ee; color: #16794a; }
    .feedback.incorrect { background: #feeceb; color: #b42318; }
    .feedback strong { display: block; font-size: 14px; }
    .feedback p { margin: 4px 0 0; color: var(--muted); font-size: 12px; line-height: 1.5; }
    .feedback .correct-answer { color: var(--ink); font-size: 15px; font-weight: 750; }
    .button { display: inline-flex; min-height: 48px; align-items: center; justify-content: center; padding: 0 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); font-size: 14px; font-weight: 750; cursor: pointer; touch-action: manipulation; }
    .button.primary { width: 100%; margin-top: 15px; border-color: var(--accent); background: var(--accent); color: #fff; }
    .exercise-action-bar { position: fixed; z-index: 10; inset: auto 0 0; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); border-top: 1px solid var(--border); background: rgba(245, 247, 251, .96); backdrop-filter: blur(12px); }
    .exercise-action-bar .button.primary { display: flex; width: min(100%, 688px); min-height: 52px; margin: 0 auto; }
    .navigation { display: flex; justify-content: space-between; gap: 12px; margin-top: 12px; }
    .navigation .button { min-width: 104px; }
    .button:disabled { opacity: .42; cursor: default; transform: none; }
    .footer { margin-top: 24px; color: var(--muted); font-size: 12px; line-height: 1.5; text-align: center; }
    .page.auto-page { padding-bottom: calc(100px + env(safe-area-inset-bottom)); }
    .auto-card { position: relative; display: grid; min-height: 42vh; align-content: center; gap: 18px; margin-top: 12px; padding: 24px 18px; border: 1px solid var(--border); border-radius: 18px; background: var(--surface); text-align: center; }
    .auto-card .auto-german { margin: 0; font-size: clamp(28px, 8vw, 42px); font-weight: 800; line-height: 1.3; overflow-wrap: anywhere; }
    .auto-card .auto-russian { margin: 0; color: var(--muted); font-size: clamp(19px, 5vw, 24px); line-height: 1.5; overflow-wrap: anywhere; }
    .auto-example-label { margin: 4px 0 -12px; color: var(--muted); font-size: 11px; font-weight: 750; letter-spacing: .08em; text-transform: uppercase; }
    .auto-card .auto-example { margin: 0; color: var(--muted); font-size: clamp(15px, 4vw, 19px); line-height: 1.55; overflow-wrap: anywhere; }
    .auto-settings-panel { display: grid; justify-items: center; gap: 4px; margin-top: 14px; padding: 8px 12px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); }
    .auto-settings { display: grid; width: min(100%, 688px); grid-template-columns: 1fr 1fr; gap: 6px 12px; }
    .auto-toggle { display: flex; min-height: 42px; align-items: center; gap: 9px; font-size: 14px; font-weight: 700; }
    .auto-toggle input { width: 20px; height: 20px; margin: 0; accent-color: var(--accent); }
    .auto-example-toggle { grid-column: 1 / -1; }
    .auto-interval { display: grid; grid-column: 1 / -1; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px; min-height: 42px; font-size: 13px; font-weight: 700; }
    .auto-interval input { width: 100%; min-width: 0; accent-color: var(--accent); }
    .auto-speed { grid-column: 1 / -1; }
    .auto-status { min-height: 20px; margin: 12px 0 0; color: var(--muted); font-size: 13px; line-height: 1.5; text-align: center; }
    .auto-action-bar { gap: 0; }
    .auto-action-bar .button.primary { width: min(100%, 688px); }
    .auto-done { padding: 24px 18px; text-align: center; }
    .auto-done h2 { margin: 0 0 8px; font-size: 24px; }
    .auto-done p { margin: 0; color: var(--muted); line-height: 1.5; }
    .auto-done-actions { display: grid; gap: 10px; margin-top: 22px; }
    .auto-list { display: grid; gap: 10px; margin-top: 16px; }
    .auto-list-item { padding: 14px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); }
    .auto-list-item.is-search-match { border-color: var(--accent); }
    .auto-list-item p { margin: 0; line-height: 1.5; overflow-wrap: anywhere; }
    .auto-list-item .auto-list-de { font-size: 16px; font-weight: 750; }
    .auto-list-item .auto-list-ru { margin-top: 4px; color: var(--muted); font-size: 14px; }
    .auto-list-item .auto-list-sentence { margin-top: 10px; color: var(--muted); font-size: 13px; }
    .words-card { min-height: 0; align-content: start; gap: 12px; text-align: left; }
    .words-card-header { display: grid; width: 100%; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .words-card-header .button { width: 100%; min-width: 0; min-height: 44px; padding: 0 8px; font-size: 13px; }
    .words-card .auto-german { text-align: center; }
    .words-card .words-pos { margin: -8px 0 0; color: var(--muted); font-size: 12px; text-align: center; }
    .words-details { display: grid; gap: 10px; }
    .word-detail { padding-bottom: 9px; border-bottom: 1px solid var(--border); }
    .word-detail:last-child { padding-bottom: 0; border-bottom: 0; }
    .word-detail-label { display: block; margin-bottom: 3px; color: var(--muted); font-size: 11px; font-weight: 750; letter-spacing: .04em; text-transform: uppercase; }
    .word-detail-value { margin: 0; font-size: 14px; line-height: 1.5; overflow-wrap: anywhere; }
    .word-example-de { font-weight: 700; }
    @media (min-width: 600px) {
      .page { width: min(100% - 48px, 720px); }
      .header { padding-bottom: 22px; }
      .topic-card { padding: 14px; }
      .info-card, .exercise-card { padding: 19px; }
      .auto-card { min-height: 360px; }
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { scroll-behavior: auto !important; transition-duration: .01ms !important; }
    }
  </style>
</head>
<body>
  <main class="page" id="app" aria-live="polite"></main>
  <script id="topic-data" type="application/json">${topicData}</script>
  <script id="auto-data" type="application/json">${autoData}</script>
  <script id="verb-prepositions-data" type="application/json">${verbPrepositionsDataJson}</script>
  <script id="words-data" type="application/json">${wordsDeData}</script>
  <script id="words-en-data" type="application/json">${wordsEnData}</script>
  <script>
    'use strict';
    const TOPICS = JSON.parse(document.getElementById('topic-data').textContent);
    const AUTO_DATA = JSON.parse(document.getElementById('auto-data').textContent);
    const VERB_PREPOSITIONS_DATA = JSON.parse(document.getElementById('verb-prepositions-data').textContent);
    const WORDS_DATA = JSON.parse(document.getElementById('words-data').textContent);
    const WORDS_EN_DATA = JSON.parse(document.getElementById('words-en-data').textContent);
    const WORDS_SECTION = {
      id: 'words',
      type: 'vocabulary',
      titleRu: 'Словарь Words DE',
      titleDe: 'Немецкий словарь',
      language: 'de-DE',
      items: WORDS_DATA.words.map((word, index) => ({
        ...word,
        id: String(index),
        de: word.word,
        spokenDe: word.spoken || word.word.replace(/\\./g, ''),
        ru: word.translations.join('; '),
        sentenceDe: word.example.de,
        sentenceRu: word.example.ru,
      })),
    };
    const WORDS_EN_SECTION = {
      id: 'words-en',
      type: 'vocabulary',
      titleRu: 'Словарь Words EN',
      titleDe: 'Английский словарь',
      language: 'en-US',
      items: WORDS_EN_DATA.words.map((word, index) => ({
        ...word,
        id: String(index),
        de: word.word,
        spokenDe: word.word,
        language: 'en-US',
        ru: word.translations.join('; '),
        sentenceDe: word.example.en,
        sentenceRu: word.example.ru,
      })),
    };
    const createVerbPrepositionsSection = () => ({
      id: 'verb-prepositions',
      type: 'vocabulary',
      titleRu: 'Глаголы с предлогами',
      titleDe: 'Verben mit Präpositionen',
      language: 'de-DE',
      items: VERB_PREPOSITIONS_DATA.entries.map((entry) => {
        const example = entry.examples[Math.floor(Math.random() * entry.examples.length)];
        return {
          id: entry.id,
          de: entry.verb + ' ' + entry.preposition,
          spokenDe: entry.verb + ' ' + entry.preposition,
          ru: entry.translation,
          case: entry.case,
          caseLabel: entry.preposition + ' + ' + entry.case,
          sentenceDe: example.de,
          sentenceRu: example.ru,
          examples: entry.examples,
        };
      }),
    });
    let VERB_PREPOSITIONS_SECTION = createVerbPrepositionsSection();
    ${progressStoreSource}
    const progressStore = createProgressStore(window.localStorage);
    const AUTO_ROUNDS_STORAGE_KEY = 'wort-fuer-wort-auto-rounds-v1';
    const AUTO_SETTINGS_STORAGE_KEY = 'wort-fuer-wort-auto-settings-v1';
    const WORDS_SETTINGS_STORAGE_KEY = 'wort-fuer-wort-words-settings-v1';
    const WORDS_EN_SETTINGS_STORAGE_KEY = 'wort-fuer-wort-words-en-settings-v1';
    const VERB_PREPOSITIONS_SETTINGS_STORAGE_KEY = 'wort-fuer-wort-verb-prepositions-settings-v1';
    const WORDS_POSITION_STORAGE_KEY = 'wort-fuer-wort-words-position-v1';
    const WORDS_EN_POSITION_STORAGE_KEY = 'wort-fuer-wort-words-en-position-v1';
    const VERB_PREPOSITIONS_POSITION_STORAGE_KEY = 'wort-fuer-wort-verb-prepositions-position-v1';
    const DEFAULT_AUTO_SETTINGS = {
      autoEnabled: true,
      autoRussianEnabled: true,
      autoIntervalMs: 250,
      autoSpeechRate: 1.25,
      autoExampleEnabled: false,
      autoFormsEnabled: false,
    };
    const readAutoSettings = (storageKey) => {
      const stored = window.localStorage.getItem(storageKey);
      if (stored === null) return { ...DEFAULT_AUTO_SETTINGS };
      let settings;
      try {
        settings = JSON.parse(stored);
      } catch (error) {
        throw new Error('Настройки озвучивания повреждены. Очисти сохранённые настройки и попробуй снова.');
      }
      if (
        typeof settings !== 'object' ||
        settings === null ||
        typeof settings.autoEnabled !== 'boolean' ||
        typeof settings.autoRussianEnabled !== 'boolean' ||
        !Number.isSafeInteger(settings.autoIntervalMs) ||
        settings.autoIntervalMs < 100 ||
        settings.autoIntervalMs > 1000 ||
        typeof settings.autoSpeechRate !== 'number' ||
        !Number.isFinite(settings.autoSpeechRate) ||
        settings.autoSpeechRate < 0.7 ||
        settings.autoSpeechRate > 2.5 ||
        typeof settings.autoExampleEnabled !== 'boolean' ||
        (settings.autoFormsEnabled !== undefined && typeof settings.autoFormsEnabled !== 'boolean')
      ) {
        throw new Error('Настройки озвучивания повреждены. Очисти сохранённые настройки и попробуй снова.');
      }
      return {
        ...settings,
        autoFormsEnabled: settings.autoFormsEnabled === undefined ? false : settings.autoFormsEnabled,
      };
    };
    const saveAutoSettings = (storageKey) => {
      window.localStorage.setItem(storageKey, JSON.stringify({
        autoEnabled: state.autoEnabled,
        autoRussianEnabled: state.autoRussianEnabled,
        autoIntervalMs: state.autoIntervalMs,
        autoSpeechRate: state.autoSpeechRate,
        autoExampleEnabled: state.autoExampleEnabled,
        autoFormsEnabled: state.autoFormsEnabled,
      }));
    };
    const isVerbPrepositionsSection = (section) => section.id === VERB_PREPOSITIONS_SECTION.id;
    const isWordsSection = (section) => (
      section.id === WORDS_SECTION.id ||
      section.id === WORDS_EN_SECTION.id ||
      isVerbPrepositionsSection(section)
    );
    const getAutoSettingsStorageKey = (section) => (
      section.id === WORDS_EN_SECTION.id
        ? WORDS_EN_SETTINGS_STORAGE_KEY
        : section.id === WORDS_SECTION.id
          ? WORDS_SETTINGS_STORAGE_KEY
          : isVerbPrepositionsSection(section)
            ? VERB_PREPOSITIONS_SETTINGS_STORAGE_KEY
            : AUTO_SETTINGS_STORAGE_KEY
    );
    const getWordsPositionStorageKey = (section) => (
      section.id === WORDS_EN_SECTION.id
        ? WORDS_EN_POSITION_STORAGE_KEY
        : isVerbPrepositionsSection(section)
          ? VERB_PREPOSITIONS_POSITION_STORAGE_KEY
          : WORDS_POSITION_STORAGE_KEY
    );
    const loadAutoSettings = (section) => {
      Object.assign(state, readAutoSettings(getAutoSettingsStorageKey(section)));
    };
    const readWordsPosition = (section) => {
      const stored = window.localStorage.getItem(getWordsPositionStorageKey(section));
      if (stored === null) return 0;
      const position = Number(stored);
      if (
        !Number.isSafeInteger(position) ||
        position < 0 ||
        position >= section.items.length
      ) {
        return 0;
      }
      return position;
    };
    const saveWordsPosition = (section, index) => {
      window.localStorage.setItem(getWordsPositionStorageKey(section), String(index));
    };
    const readAutoRounds = () => {
      const stored = window.localStorage.getItem(AUTO_ROUNDS_STORAGE_KEY);
      if (stored === null) return {};
      const counts = JSON.parse(stored);
      if (
        typeof counts !== 'object' ||
        counts === null ||
        Array.isArray(counts) ||
        !Object.values(counts).every((count) => Number.isSafeInteger(count) && count >= 0)
      ) {
        throw new Error('Счётчик кругов Auto повреждён. Очисти прогресс и попробуй снова.');
      }
      return counts;
    };
    const getAutoRoundCount = (sectionId) => readAutoRounds()[sectionId] || 0;
    const markAutoRoundCompleted = (sectionId) => {
      const counts = readAutoRounds();
      counts[sectionId] = (counts[sectionId] || 0) + 1;
      window.localStorage.setItem(AUTO_ROUNDS_STORAGE_KEY, JSON.stringify(counts));
    };
    const LEVELS = [
      'A2',
      'B1',
      'B2',
      'Местоимения',
      'Auto',
      'Words DE',
      'Words EN',
      'Глаголы + предлоги',
    ];
    const app = document.getElementById('app');
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const state = {
      level: 'A2',
      selected: [],
      feedback: null,
      exerciseSets: Object.create(null),
      hasAttempted: false,
      speechStatus: SpeechRecognition
        ? 'Произнеси предложение по-немецки. Для сомнительных слов я попробую подобрать похожие слова из ответа.'
        : 'Голосовой ввод не поддерживается этим браузером. Можно выбрать слова вручную.',
      speechListening: false,
      autoEnabled: true,
      autoRussianEnabled: true,
      autoIntervalMs: 250,
      autoSpeechRate: 1.25,
      autoExampleEnabled: false,
      autoFormsEnabled: false,
      autoSpeechStatus: '',
      autoSectionId: null,
      autoItemId: null,
      autoSpeechCompleted: false,
      autoSearchQuery: '',
    };
    const canSynthesizeSpeech = 'speechSynthesis' in window
      && typeof window.SpeechSynthesisUtterance === 'function';
    let activeRecognition = null;
    let autoSpeechToken = 0;
    let autoSequenceTimer = null;
    let autoAdvanceTimer = null;
    const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[char]);
    const normalizeAutoSearchText = (value) => String(value)
      .toLocaleLowerCase('de-DE')
      .replace(/ß/g, 'ss')
      .normalize('NFD')
      .replace(/[\\u0300-\\u036f]/g, '')
      .replace(/[^a-z0-9а-я\\s]/gi, ' ')
      .trim();
    const searchEditDistance = (left, right) => {
      if (Math.abs(left.length - right.length) > 2) return 3;
      let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
      for (let row = 1; row <= left.length; row += 1) {
        const current = [row];
        for (let column = 1; column <= right.length; column += 1) {
          current[column] = Math.min(
            current[column - 1] + 1,
            previous[column] + 1,
            previous[column - 1] + (left[row - 1] === right[column - 1] ? 0 : 1),
          );
        }
        previous = current;
      }
      return previous[right.length];
    };
    const autoSearchTokenMatches = (queryToken, candidateTokens) => candidateTokens.some((candidate) => {
      if (candidate.includes(queryToken)) return true;
      const maxDistance = queryToken.length >= 8 ? 2 : 1;
      return queryToken.length >= 4
        && Math.abs(candidate.length - queryToken.length) <= maxDistance
        && searchEditDistance(queryToken, candidate) <= maxDistance;
    });
    const findAutoSearchMatches = (query) => {
      const normalizedQuery = normalizeAutoSearchText(query);
      const queryTokens = normalizedQuery.split(/\\s+/).filter(Boolean);
      if (!queryTokens.length) return [];
      return [...AUTO_DATA.sections, WORDS_SECTION, WORDS_EN_SECTION, VERB_PREPOSITIONS_SECTION].flatMap((section, sectionIndex) => section.items.map((item, itemIndex) => {
        const synonyms = (item.synonyms || []).flatMap((synonym) => [
          normalizeAutoSearchText(synonym.word),
          normalizeAutoSearchText(synonym.translation),
        ]);
        const fields = [
          normalizeAutoSearchText(item.de),
          normalizeAutoSearchText(item.ru),
          normalizeAutoSearchText(item.sentenceDe),
          normalizeAutoSearchText(section.titleRu),
          normalizeAutoSearchText(section.titleDe),
          normalizeAutoSearchText(item.spokenDe || ''),
          ...synonyms,
        ];
        const fieldTokens = fields.flatMap((field) => field.split(/\\s+/).filter(Boolean));
        if (!queryTokens.every((token) => autoSearchTokenMatches(token, fieldTokens))) return null;
        const german = fields[0];
        const russian = fields[1];
        const score = queryTokens.reduce((total, token) => total
          + (german.split(/\\s+/).includes(token) ? 100 : german.includes(token) ? 70
            : german.split(/\\s+/).some((candidate) => autoSearchTokenMatches(token, [candidate])) ? 60
              : russian.includes(token) ? 55
                : fields.some((field) => field.includes(token)) ? 25 : 0), 0)
          + ((fields[3] + ' ' + fields[4]).includes(normalizedQuery) ? 20 : 0);
        return {
          section,
          item,
          index: itemIndex,
          score,
          order: sectionIndex * 10000 + itemIndex,
          isWords: isWordsSection(section),
        };
      })).filter(Boolean).sort((left, right) => right.score - left.score || left.order - right.order);
    };
    const renderAutoSearchResults = (query) => {
      const normalizedQuery = normalizeAutoSearchText(query);
      if (!normalizedQuery) return '';
      const matches = findAutoSearchMatches(normalizedQuery);
      if (!matches.length) return '<p class="search-result-summary">Ничего не найдено</p>';
      const visibleMatches = matches.slice(0, 10);
      return '<p class="search-result-summary">' + (matches.length > visibleMatches.length
        ? 'Показаны первые ' + visibleMatches.length + ' из ' + matches.length
        : 'Найдено: ' + matches.length) + '</p>'
        + visibleMatches.map(({ section, item, index, isWords }) => {
          const language = section.language === 'en-US' ? 'en' : 'de';
          return '<button class="auto-search-result" type="button" data-action="' + (isWords ? 'words-search-open' : 'auto-search-open') + '" data-section="' + escapeHtml(section.id) + '" data-item="' + escapeHtml(item.id) + '" data-deck="' + escapeHtml(section.id) + '" data-index="' + index + '"><span class="search-result-de" lang="' + language + '">' + escapeHtml(item.de) + '</span><span class="search-result-ru" lang="ru">' + escapeHtml(item.ru) + '</span><span class="search-result-sentence" lang="' + language + '">' + escapeHtml(item.sentenceDe) + '</span><span class="search-result-section">' + escapeHtml(section.titleRu) + '</span></button>';
        }).join('');
    };
    const tokenize = (sentence) => sentence.trim().split(/\\s+/).filter(Boolean);
    const normalizeWord = (word) => word
      .toLocaleLowerCase('de-DE')
      .replace(/^[„“"'([{]+/, '')
      .replace(/[.,!?;:…»”"')\\]}“]+$/, '');
    ${answerMatchingSource}
    ${speechMatchingSource}
    const speechErrorMessage = (error) => {
      const messages = {
        'not-allowed': 'Нет доступа к микрофону. Разреши его в настройках браузера.',
        'service-not-allowed': 'Браузер запретил службу распознавания речи.',
        'no-speech': 'Речь не распознана. Попробуй говорить громче и ближе к микрофону.',
        'audio-capture': 'Не удалось получить звук с микрофона.',
        network: 'Для распознавания речи этому браузеру может понадобиться интернет.',
        aborted: 'Распознавание остановлено.',
      };
      return messages[error] || 'Ошибка распознавания речи. Попробуй ещё раз или собери ответ вручную.';
    };
    const stopSpeechRecognition = () => {
      if (!activeRecognition) return;
      state.speechListening = false;
      activeRecognition.stop();
    };
    const playCorrectAnswer = () => {
      const route = currentRoute();
      if (!canSynthesizeSpeech || !state.hasAttempted || !route) return;
      const utterance = new window.SpeechSynthesisUtterance(route.topic.exercises[route.index].answer);
      utterance.lang = 'de-DE';
      const germanVoice = window.speechSynthesis.getVoices()
        .find((voice) => voice.lang.toLocaleLowerCase().startsWith('de'));
      if (germanVoice) utterance.voice = germanVoice;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    };
    const startSpeechRecognition = () => {
      if (!SpeechRecognition) return;
      const route = currentRoute();
      if (!route) return;
      const exerciseId = route.topic.exercises[route.index].id;
      state.selected = [];
      state.feedback = null;
      state.speechStatus = 'Слушаю… Говори по-немецки.';
      state.speechListening = true;
      const recognition = new SpeechRecognition();
      activeRecognition = recognition;
      recognition.lang = 'de-DE';
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 5;
      recognition.onresult = (event) => {
        const current = currentRoute();
        if (
          !current ||
          current.topic.id !== route.topic.id ||
          current.topic.exercises[current.index].id !== exerciseId
        ) return;
        const exercise = current.topic.exercises[current.index];
        const alternatives = Array.from(event.results[0], (alternative) => alternative.transcript.trim())
          .filter(Boolean);
        const match = matchSpeechAlternatives(alternatives, exercise.options, exercise.answer);
        state.selected = match.selected;
        state.speechListening = false;
        const approximateStatus = match.approximate.length
          ? 'Похожие слова сопоставлены: ' + match.approximate.map(({ spoken, matched }) => '«' + spoken + '» → «' + matched + '»').join(', ') + '. '
          : '';
        const unrecognizedStatus = match.unrecognized.length
          ? 'Не распознаны: ' + match.unrecognized.join(', ') + '. Ответ можно поправить вручную.'
          : 'Слова выбраны — проверь ответ.';
        state.speechStatus = '' //'Распознано: «' + match.transcript + '». ' + approximateStatus + unrecognizedStatus;
        render();
      };
      recognition.onerror = (event) => {
        const current = currentRoute();
        if (
          !current ||
          current.topic.id !== route.topic.id ||
          current.topic.exercises[current.index].id !== exerciseId
        ) return;
        state.speechListening = false;
        state.speechStatus = speechErrorMessage(event.error);
        render();
      };
      recognition.onend = () => {
        if (activeRecognition !== recognition) return;
        if (activeRecognition === recognition) activeRecognition = null;
        if (state.speechListening) {
          state.speechListening = false;
          state.speechStatus = 'Речь не распознана. Попробуй ещё раз или выбери слова вручную.';
          render();
        }
      };
      try {
        recognition.start();
        render();
      } catch (error) {
        state.speechListening = false;
        state.speechStatus = 'Не удалось запустить микрофон: ' + (error.message || 'попробуй ещё раз.');
        activeRecognition = null;
        render();
      }
    };
    const shuffleWordOptions = (options, answer) => {
      const shuffled = [...options];
      for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
      }
      const answerWords = tokenize(answer).map(normalizeWord);
      if (answerWords.every((word, index) => normalizeWord(shuffled[index]) === word)) {
        [shuffled[0], shuffled[answerWords.length]] = [shuffled[answerWords.length], shuffled[0]];
      }
      return shuffled;
    };
    const pickExerciseSet = (topicId, exercises) => {
      const availableExercises = progressStore.getExercisesForNextRound(topicId, exercises);
      const shuffled = [...availableExercises];
      for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
      }
      return shuffled.slice(0, ${SESSION_EXERCISE_COUNT}).map((exercise) => ({
        ...exercise,
        options: shuffleWordOptions(exercise.options, exercise.answer),
      }));
    };
    const goHome = () => { location.hash = '#/'; };
    const goToExercise = (topicId, index) => {
      location.hash = '#/topic/' + encodeURIComponent(topicId) + '/' + index;
    };
    const currentRoute = () => {
      const parts = decodeURIComponent(location.hash.replace(/^#\\/?/, '')).split('/');
      if (parts[0] !== 'topic' || !parts[1]) return null;
      const topicPool = TOPICS.find((item) => item.id === parts[1]);
      if (!topicPool) return null;
      const exercises = state.exerciseSets[topicPool.id]
        || (state.exerciseSets[topicPool.id] = pickExerciseSet(topicPool.id, topicPool.exercises));
      const topic = { ...topicPool, exercises };
      const index = Number.parseInt(parts[2] || '0', 10);
      return { topic, index: Number.isFinite(index) ? Math.max(0, Math.min(index, topic.exercises.length - 1)) : 0 };
    };
    const currentAutoRoute = () => {
      const parts = decodeURIComponent(location.hash.replace(/^#\\/?/, '')).split('/');
      if (parts[0] === VERB_PREPOSITIONS_SECTION.id) {
        const index = Number.parseInt(parts[1] || '0', 10);
        if (!Number.isInteger(index) || index < 0 || index >= VERB_PREPOSITIONS_SECTION.items.length) return null;
        return {
          section: VERB_PREPOSITIONS_SECTION,
          completed: false,
          index,
          isWords: true,
          isVerbPrepositions: true,
        };
      }
      if (parts[0] === 'words' || parts[0] === 'words-en') {
        const section = parts[0] === 'words-en' ? WORDS_EN_SECTION : WORDS_SECTION;
        const index = Number.parseInt(parts[1] || '0', 10);
        if (!Number.isInteger(index) || index < 0 || index >= section.items.length) return null;
        return { section, completed: false, index, isWords: true };
      }
      const completed = parts[0] === 'auto-complete';
      if ((!completed && parts[0] !== 'auto') || !parts[1]) return null;
      const section = AUTO_DATA.sections.find((item) => item.id === parts[1]);
      if (!section) return null;
      if (completed) return { section, completed: true, index: section.items.length, isWords: false };
      const index = Number.parseInt(parts[2] || '0', 10);
      if (!Number.isInteger(index) || index < 0 || index >= section.items.length) return null;
      return { section, completed: false, index, isWords: false };
    };
    const getActiveAutoSettingsStorageKey = () => {
      const section = state.autoSectionId === WORDS_SECTION.id
        ? WORDS_SECTION
        : state.autoSectionId === WORDS_EN_SECTION.id
          ? WORDS_EN_SECTION
          : state.autoSectionId === VERB_PREPOSITIONS_SECTION.id
            ? VERB_PREPOSITIONS_SECTION
          : AUTO_DATA.sections.find((item) => item.id === state.autoSectionId);
      return section ? getAutoSettingsStorageKey(section) : AUTO_SETTINGS_STORAGE_KEY;
    };
    const currentAutoListRoute = () => {
      const parts = decodeURIComponent(location.hash.replace(/^#\\/?/, '')).split('/');
      if (parts[0] !== 'auto-list' || !parts[1]) return null;
      const section = AUTO_DATA.sections.find((item) => item.id === parts[1]);
      if (!section) return null;
      const itemId = parts[2] || null;
      if (itemId && !section.items.some((item) => item.id === itemId)) return null;
      return { section, itemId };
    };
    const renderHeader = () => '<header class="header"><p class="brand">Wort für Wort</p><p class="caption">Немецкий и английский — по шагам</p><div class="app-search"><input type="search" data-auto-search aria-label="Поиск слов и предложений на немецком, английском или русском" placeholder="Поиск: DE, EN или русский" autocomplete="off" value="' + escapeHtml(state.autoSearchQuery) + '"><div class="auto-search-results" data-auto-search-results>' + renderAutoSearchResults(state.autoSearchQuery) + '</div></div></header>';
    const clearAutoTimers = () => {
      window.clearTimeout(autoSequenceTimer);
      window.clearTimeout(autoAdvanceTimer);
      autoSequenceTimer = null;
      autoAdvanceTimer = null;
    };
    const stopAutoPlayback = () => {
      autoSpeechToken += 1;
      clearAutoTimers();
      if (state.autoSectionId && canSynthesizeSpeech) window.speechSynthesis.cancel();
      state.autoSpeechCompleted = false;
    };
    const findVoice = (language) => {
      const voices = window.speechSynthesis.getVoices();
      const normalizedLanguage = language.toLocaleLowerCase();
      return voices.find((voice) => voice.lang.toLocaleLowerCase() === normalizedLanguage)
        || voices.find((voice) => voice.lang.toLocaleLowerCase().startsWith(language.slice(0, 2)));
    };
    const scheduleAutoAdvance = (section, index) => {
      window.clearTimeout(autoAdvanceTimer);
      const token = autoSpeechToken;
      autoAdvanceTimer = window.setTimeout(() => {
        autoAdvanceTimer = null;
        const route = currentAutoRoute();
        if (
          token !== autoSpeechToken ||
          !state.autoEnabled ||
          !route ||
          route.completed ||
          route.section.id !== section.id ||
          route.index !== index
        ) return;
        goToAutoItem(section.id, index + 1);
      }, state.autoIntervalMs);
    };
    const setAutoPlaybackEnabled = (enabled, route) => {
      state.autoEnabled = enabled;
      if (state.autoEnabled && state.autoSpeechCompleted) {
        scheduleAutoAdvance(route.section, route.index);
      } else if (!state.autoEnabled) {
        window.clearTimeout(autoAdvanceTimer);
        autoAdvanceTimer = null;
      }
      saveAutoSettings(getAutoSettingsStorageKey(route.section));
      render();
    };
    const completeAutoSpeech = (token, section, index) => {
      if (token !== autoSpeechToken) return;
      state.autoSpeechCompleted = true;
      state.autoSpeechStatus = '';
      if (state.autoEnabled) scheduleAutoAdvance(section, index);
      render();
    };
    const speakAutoText = (text, language, token, onEnd) => {
      const utterance = new window.SpeechSynthesisUtterance(text);
      utterance.lang = language;
      utterance.rate = state.autoSpeechRate;
      const voice = findVoice(language);
      if (voice) utterance.voice = voice;
      utterance.onend = onEnd;
      utterance.onerror = () => {
        if (token !== autoSpeechToken) return;
        autoSpeechToken += 1;
        clearAutoTimers();
        state.autoEnabled = false;
        state.autoSpeechCompleted = false;
        state.autoSpeechStatus = 'Не удалось озвучить элемент. Проверьте системный голос; можно перейти дальше вручную.';
        saveAutoSettings(getActiveAutoSettingsStorageKey());
        render();
      };
      try {
        window.speechSynthesis.speak(utterance);
      } catch (error) {
        if (token !== autoSpeechToken) return;
        clearAutoTimers();
        state.autoEnabled = false;
        state.autoSpeechCompleted = false;
        state.autoSpeechStatus = 'Не удалось запустить озвучивание: ' + (error.message || 'проверьте системные настройки речи; можно перейти дальше вручную.');
        saveAutoSettings(getActiveAutoSettingsStorageKey());
        render();
      }
    };
    const playAutoExampleOrComplete = (token, section, index) => {
      const shouldPlayExample = state.autoExampleEnabled && section.type !== 'phrase';
      if (!shouldPlayExample) {
        completeAutoSpeech(token, section, index);
        return;
      }
      state.autoSpeechStatus = 'Озвучивается предложение…';
      render();
      speakAutoText(
        section.items[index].sentenceDe,
        section.language || 'de-DE',
        token,
        () => completeAutoSpeech(token, section, index),
      );
    };
    const continueAutoPlayback = (token, section, index) => {
      if (!state.autoRussianEnabled) {
        playAutoExampleOrComplete(token, section, index);
        return;
      }
      state.autoSpeechStatus = 'Иностранный текст завершён; скоро прозвучит перевод…';
      render();
      autoSequenceTimer = window.setTimeout(() => {
        autoSequenceTimer = null;
        if (token !== autoSpeechToken) return;
        state.autoSpeechStatus = 'Озвучивается русский перевод…';
        render();
        if (!state.autoRussianEnabled) {
          playAutoExampleOrComplete(token, section, index);
          return;
        }
        speakAutoText(section.items[index].ru, 'ru-RU', token, () => {
          if (!state.autoExampleEnabled) {
            completeAutoSpeech(token, section, index);
            return;
          }
          state.autoSpeechStatus = 'Перевод завершён; скоро прозвучит немецкий пример…';
          render();
          autoSequenceTimer = window.setTimeout(() => {
            autoSequenceTimer = null;
            if (token !== autoSpeechToken) return;
            playAutoExampleOrComplete(token, section, index);
          }, 70);
        });
      }, 70);
    };
    const startAutoPlayback = (section, index) => {
      clearAutoTimers();
      autoSpeechToken += 1;
      const token = autoSpeechToken;
      const item = section.items[index];
      state.autoSpeechCompleted = false;
      if (!canSynthesizeSpeech) {
        state.autoSpeechStatus = 'Озвучивание не поддерживается этим браузером. Можно продолжать вручную.';
        return;
      }
      state.autoSpeechStatus = section.language === 'en-US'
        ? 'Озвучивается английский…'
        : 'Озвучивается немецкий…';
      const onGermanEnd = () => {
        if (token !== autoSpeechToken) return;
        const formText = isWordsSection(section) && state.autoFormsEnabled
          ? getWordFormSpeech(item)
          : null;
        if (!formText) {
          continueAutoPlayback(token, section, index);
          return;
        }
        state.autoSpeechStatus = 'Скоро прозвучит форма слова…';
        render();
        autoSequenceTimer = window.setTimeout(() => {
          autoSequenceTimer = null;
          if (token !== autoSpeechToken) return;
          if (!state.autoFormsEnabled) {
            continueAutoPlayback(token, section, index);
            return;
          }
          state.autoSpeechStatus = 'Озвучивается форма слова…';
          render();
          speakAutoText(formText, section.language || 'de-DE', token, () => continueAutoPlayback(token, section, index));
        }, 100);
      };
      speakAutoText(item.spokenDe || item.de, section.language || 'de-DE', token, onGermanEnd);
    };
    const goToAutoItem = (sectionId, index) => {
      const section = sectionId === WORDS_SECTION.id
        ? WORDS_SECTION
        : sectionId === WORDS_EN_SECTION.id
          ? WORDS_EN_SECTION
          : sectionId === VERB_PREPOSITIONS_SECTION.id
            ? VERB_PREPOSITIONS_SECTION
            : AUTO_DATA.sections.find((item) => item.id === sectionId);
      if (!section) return;
      stopAutoPlayback();
      state.autoSectionId = section.id;
      if (index >= section.items.length) {
        state.autoItemId = null;
        state.autoSpeechStatus = '';
        markAutoRoundCompleted(section.id);
        if (isWordsSection(section)) {
          goToAutoItem(section.id, 0);
          return;
        }
        const sectionIndex = AUTO_DATA.sections.findIndex((item) => item.id === section.id);
        const nextSection = AUTO_DATA.sections[(sectionIndex + 1) % AUTO_DATA.sections.length];
        openAutoSection(nextSection.id);
        return;
      }
      state.autoItemId = section.items[index].id;
      state.autoSpeechStatus = '';
      startAutoPlayback(section, index);
      location.hash = section.id === WORDS_SECTION.id
        ? '#/words/' + index
        : section.id === WORDS_EN_SECTION.id
          ? '#/words-en/' + index
          : section.id === VERB_PREPOSITIONS_SECTION.id
            ? '#/' + VERB_PREPOSITIONS_SECTION.id + '/' + index
          : '#/auto/' + encodeURIComponent(section.id) + '/' + index;
    };
    const openAutoSection = (sectionId) => {
      const section = AUTO_DATA.sections.find((item) => item.id === sectionId);
      if (!section) return;
      loadAutoSettings(section);
      state.autoSectionId = section.id;
      goToAutoItem(section.id, 0);
    };
    const openWords = (index = null, section = WORDS_SECTION) => {
      loadAutoSettings(section);
      state.autoSectionId = section.id;
      state.level = section === WORDS_EN_SECTION ? 'Words EN' : 'Words DE';
      goToAutoItem(section.id, index === null ? readWordsPosition(section) : index);
    };
    const openVerbPrepositions = (index = null) => {
      const previousHash = location.hash;
      VERB_PREPOSITIONS_SECTION = createVerbPrepositionsSection();
      loadAutoSettings(VERB_PREPOSITIONS_SECTION);
      state.autoSectionId = VERB_PREPOSITIONS_SECTION.id;
      state.level = 'Глаголы + предлоги';
      goToAutoItem(
        VERB_PREPOSITIONS_SECTION.id,
        index === null ? readWordsPosition(VERB_PREPOSITIONS_SECTION) : index,
      );
      if (location.hash === previousHash) render();
    };
    const openAutoList = (sectionId, itemId = null) => {
      const section = AUTO_DATA.sections.find((item) => item.id === sectionId);
      if (!section) return;
      stopAutoPlayback();
      state.autoSectionId = null;
      state.autoItemId = null;
      state.autoSpeechStatus = '';
      state.level = 'Auto';
      location.hash = '#/auto-list/' + encodeURIComponent(section.id)
        + (itemId ? '/' + encodeURIComponent(itemId) : '');
    };
    const returnToAutoTopics = () => {
      stopAutoPlayback();
      state.autoSectionId = null;
      state.autoItemId = null;
      state.autoSpeechStatus = '';
      state.level = 'Auto';
      location.hash = '#/';
    };
    const returnToWordsHome = (level = 'Words DE') => {
      stopAutoPlayback();
      state.autoSectionId = null;
      state.autoItemId = null;
      state.autoSpeechStatus = '';
      state.level = level;
      location.hash = '#/';
    };
    function renderHome() {
      const autoSelected = state.level === 'Auto';
      const wordsDeSelected = state.level === 'Words DE';
      const wordsEnSelected = state.level === 'Words EN';
      const wordsSelected = wordsDeSelected || wordsEnSelected;
      const verbPrepositionsSelected = state.level === 'Глаголы + предлоги';
      const wordsSection = wordsEnSelected ? WORDS_EN_SECTION : WORDS_SECTION;
      const topics = autoSelected || wordsSelected || verbPrepositionsSelected
        ? []
        : TOPICS.filter((topic) => topic.level === state.level);
      const pronounsSelected = state.level === 'Местоимения';
      const sectionTitle = pronounsSelected ? 'Местоимения' : 'Уровень ' + state.level;
      const sectionSummary = pronounsSelected
        ? '500 упражнений · до 15 за раунд · 150 для ед. числа и 350 для мн. числа'
        : topics.length + ' тем · ' + (state.level === 'A2' ? '50' : '100') + ' упражнений в теме · до 15 за раунд';
      const tabs = '<nav class="level-tabs" aria-label="Разделы тренажёра">'
        + LEVELS.map((level) => '<button class="tab" type="button" data-action="level" data-level="' + level + '" aria-pressed="' + (state.level === level) + '">' + level + '</button>').join('')
        + '</nav>';
      if (wordsSelected) {
        app.innerHTML = renderHeader()
          + '<section class="intro"><p class="eyebrow">ТВОЯ ПРАКТИКА</p><h1>' + (wordsEnSelected ? 'Words EN' : 'Words DE') + '</h1><p class="body-copy">' + (wordsEnSelected ? 'Учи английские слова и фразовые глаголы с примерами, переводами, синонимами и формами.' : 'Учи немецкие слова с примерами, переводами, синонимами и формами.') + '</p></section>'
          + tabs
          + '<section aria-label="Словарь ' + (wordsEnSelected ? 'Words EN' : 'Words DE') + '" data-topic-list><div class="level-heading"><h2>' + (wordsEnSelected ? 'Английские слова и фразовые глаголы' : 'Немецкие слова') + '</h2><span>' + wordsSection.items.length.toLocaleString('ru-RU') + ' слов и выражений</span></div>'
          + '<button class="topic-card" type="button" data-action="' + (wordsEnSelected ? 'words-en-open' : 'words-open') + '"><span class="topic-top"><span class="topic-number">01</span><span class="topic-meta">' + wordsSection.items.length.toLocaleString('ru-RU') + ' карточек</span></span><span class="topic-title">Начать обучение</span><span class="topic-summary">' + (wordsEnSelected ? 'Слова и фразовые глаголы с переводами, синонимами и формами' : 'Слова с переводами, синонимами, формами и примерами') + '</span><span class="topic-rounds">Кругов: ' + getAutoRoundCount(wordsSection.id) + '</span></button>'
          + '</section><footer class="footer">Используй поиск сверху, чтобы быстро открыть нужное слово.</footer>';
        return;
      }
      if (verbPrepositionsSelected) {
        app.innerHTML = renderHeader()
          + '<section class="intro"><p class="eyebrow">ТВОЯ ПРАКТИКА</p><h1>Глаголы + предлоги</h1><p class="body-copy">Учи частотные сочетания немецких глаголов с предлогами и падежами. Для каждого сочетания есть три примера; при каждом запуске выбирается один случайный.</p></section>'
          + tabs
          + '<section aria-label="Управляемые предлоги глаголов" data-topic-list><div class="level-heading"><h2>Управление глаголов</h2><span>' + VERB_PREPOSITIONS_DATA.entries.length + ' сочетаний</span></div>'
          + '<button class="topic-card" type="button" data-action="verb-prepositions-open"><span class="topic-top"><span class="topic-number">01</span><span class="topic-meta">' + VERB_PREPOSITIONS_DATA.entries.length + ' карточек</span></span><span class="topic-title">Начать тренировку</span><span class="topic-summary">Глагол + предлог + падеж, перевод и примеры</span><span class="topic-rounds">Кругов: ' + getAutoRoundCount(VERB_PREPOSITIONS_SECTION.id) + '</span></button>'
          + '</section><footer class="footer">Примеры в карточках меняются при каждом новом запуске.</footer>';
        return;
      }
      if (autoSelected) {
        app.innerHTML = renderHeader()
          + '<section class="intro"><p class="eyebrow">ТВОЯ ПРАКТИКА</p><h1>Авто</h1><p class="body-copy">Учи слова и команды для практического экзамена. Слушай немецкое произношение и переходи к следующему элементу в своём темпе.</p></section>'
          + tabs
          + '<section aria-label="Темы авто" data-topic-list><div class="level-heading"><h2>Выбери тему</h2><span>' + AUTO_DATA.sections.length + ' тем</span></div>'
          + AUTO_DATA.sections.map((section, index) => {
            const itemLabel = section.type === 'vocabulary' ? 'слов и выражений' : 'фраз';
            return '<div class="auto-topic-row"><button class="topic-card" type="button" data-action="auto-open" data-section="' + escapeHtml(section.id) + '"><span class="topic-top"><span class="topic-number">' + String(index + 1).padStart(2, '0') + '</span><span class="topic-meta">' + section.items.length + ' ' + itemLabel + '</span></span><span class="topic-title">' + escapeHtml(section.titleRu) + '</span><span class="topic-summary">' + escapeHtml(section.titleDe) + '</span><span class="topic-rounds">Кругов: ' + getAutoRoundCount(section.id) + '</span></button><button class="topic-list-button" type="button" data-action="auto-list-open" data-section="' + escapeHtml(section.id) + '" aria-label="Открыть список: ' + escapeHtml(section.titleRu) + '" title="Открыть список"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 3.75h7l4 4v12.5H7a2 2 0 0 1-2-2v-12.5a2 2 0 0 1 2-2Z"/><path d="M14 3.75v4h4M9 12h6M9 15.5h6"/></svg></button></div>';
          }).join('')
          + '</section><footer class="footer">На Samsung Galaxy озвучивание использует системный голос Android, если он доступен браузеру. Если немецкая речь не звучит, проверьте установку немецких голосовых данных в настройках синтеза речи.</footer>';
        return;
      }
      app.innerHTML = renderHeader()
        + '<section class="intro"><p class="eyebrow">ТВОЯ ПРАКТИКА</p><h1>Выбери тему</h1><p class="body-copy">Разбирай грамматику на русском и сразу закрепляй её в предложениях из жизни.</p></section>'
        + tabs + '<section aria-label="Темы: ' + escapeHtml(sectionTitle) + '" data-topic-list><div class="level-heading"><h2>' + escapeHtml(sectionTitle) + '</h2><span>' + escapeHtml(sectionSummary) + '</span></div>'
        + topics.map((topic, index) => '<button class="topic-card" type="button" data-action="open" data-topic="' + escapeHtml(topic.id) + '"><span class="topic-top"><span class="topic-number">' + String(index + 1).padStart(2, '0') + '</span><span class="topic-meta">Выполнено ' + progressStore.getCompletedCount(topic.id) + ' из ' + topic.exercises.length + '</span></span><span class="topic-title">' + escapeHtml(topic.title) + '</span><span class="topic-summary">' + escapeHtml(topic.summary) + '</span></button>').join('')
        + '</section><footer class="footer">Разбирай грамматику на русском и практикуй немецкий в предложениях из жизни.</footer>'
        + '<button class="clear-progress" type="button" data-action="clear-progress">Очистить прогресс</button>';
    }
    function renderAutoList(section, itemId) {
      app.innerHTML = renderHeader()
        + '<button class="back" type="button" data-action="auto-home">‹  Все темы Auto</button>'
        + '<section class="lesson-heading"><p class="eyebrow">AUTO · СПИСОК</p><h1>' + escapeHtml(section.titleRu) + '</h1><p class="body-copy">' + escapeHtml(section.titleDe) + '</p></section>'
        + '<section aria-label="Слова, переводы и примеры"><div class="level-heading"><h2>Слова и предложения</h2><span>' + section.items.length + ' элементов</span></div><div class="auto-list">'
        + section.items.map((item) => '<article class="auto-list-item' + (item.id === itemId ? ' is-search-match' : '') + '" data-auto-list-item="' + escapeHtml(item.id) + '"><p class="auto-list-de" lang="de">' + escapeHtml(item.de) + '</p><p class="auto-list-ru" lang="ru">' + escapeHtml(item.ru) + '</p><p class="auto-list-sentence" lang="de">' + escapeHtml(item.sentenceDe) + '</p></article>').join('')
        + '</div></section>';
      if (itemId) {
        const selectedItem = app.querySelector('[data-auto-list-item="' + itemId + '"]');
        if (selectedItem && typeof selectedItem.scrollIntoView === 'function') {
          selectedItem.scrollIntoView({ block: 'center' });
        }
      }
    }
    const renderAutoSettings = (isWords, isEnglish = false) => '<aside class="auto-settings-panel" aria-label="Настройки озвучивания"><div class="auto-settings">'
        + '<label class="auto-toggle"><input type="checkbox" data-auto-control="auto"' + (state.autoEnabled ? ' checked' : '') + (canSynthesizeSpeech ? '' : ' disabled') + '> Auto</label>'
        + '<label class="auto-toggle"><input type="checkbox" data-auto-control="russian"' + (state.autoRussianEnabled ? ' checked' : '') + (canSynthesizeSpeech ? '' : ' disabled') + '> + RU</label>'
        + '<label class="auto-toggle auto-example-toggle"><input type="checkbox" data-auto-control="example"' + (state.autoExampleEnabled ? ' checked' : '') + (canSynthesizeSpeech ? '' : ' disabled') + '> Воспроизводить предложение ' + (isEnglish ? 'EN' : 'DE') + '</label>'
        + (isWords ? '<label class="auto-toggle auto-example-toggle"><input type="checkbox" data-auto-control="forms"' + (state.autoFormsEnabled ? ' checked' : '') + (canSynthesizeSpeech ? '' : ' disabled') + '> Воспроизводить формы слова</label>' : '')
        + '<label class="auto-interval"><span>Пауза</span><input type="range" min="100" max="1000" step="50" value="' + state.autoIntervalMs + '" aria-label="Пауза перед следующим элементом" data-auto-control="interval"><output data-auto-interval-output>' + state.autoIntervalMs + ' мс</output></label>'
        + '<label class="auto-interval auto-speed"><span>Скорость</span><input type="range" min="0.7" max="2.5" step="0.05" value="' + state.autoSpeechRate + '" aria-label="Скорость воспроизведения" data-auto-control="rate"><output data-auto-rate-output>' + state.autoSpeechRate + '×</output></label>'
        + '</div></aside>';
    const ungradableAdjectives = new Set([
      'absolut', 'alle', 'all', 'einmalig', 'einzig', 'erste', 'erster', 'identisch',
      'letzt', 'maximal', 'minimal', 'optimal', 'schwanger', 'tot', 'unendlich',
      'vollständig',
    ]);
    const irregularSuperlatives = {
      gut: 'am besten',
      besser: 'am besten',
      best: 'am besten',
      viel: 'am meisten',
      'meiste, die meisten': 'am meisten',
      'die meisten': 'am meisten',
      wenig: 'am wenigsten',
      hoch: 'am höchsten',
      groß: 'am größten',
      alt: 'am ältesten',
      jung: 'am jüngsten',
      nah: 'am nächsten',
      nahe: 'am nächsten',
      nächst: 'am nächsten',
      lang: 'am längsten',
      kurz: 'am kürzesten',
      kalt: 'am kältesten',
      gesund: 'am gesündesten',
      krank: 'am kränksten',
      stark: 'am stärksten',
      schwach: 'am schwächsten',
      warm: 'am wärmsten',
      arm: 'am ärmsten',
      hart: 'am härtesten',
      klug: 'am klügsten',
      dumm: 'am dümmsten',
      scharf: 'am schärfsten',
      grob: 'am gröbsten',
      schmal: 'am schmälsten',
      arg: 'am ärgsten',
      rot: 'am rötesten',
      lieb: 'am liebsten',
      lieber: 'am liebsten',
      schlimmer: 'am schlimmsten',
      äußerste: 'am äußersten',
      äußere: 'am äußersten',
      inner: 'am innersten',
      ober: 'am obersten',
    };
    const getAdjectiveSuperlative = (word) => {
      const adjective = String(word).trim().toLocaleLowerCase('de-DE');
      if (!adjective || /[\\s\\d]/.test(adjective) || ungradableAdjectives.has(adjective)) return null;
      if (Object.hasOwn(irregularSuperlatives, adjective)) return irregularSuperlatives[adjective];
      const needsExtraE = !adjective.endsWith('isch') && /(?:d|t|s|ß|z|x|sch)$/.test(adjective);
      return 'am ' + adjective + (needsExtraE ? 'esten' : 'sten');
    };
    const getWordFormSpeech = (item) => {
      if (item.pastSimple && item.pastParticiple) {
        return item.pastSimple + ' / ' + item.pastParticiple;
      }
      if (item.pastForm) return item.pastForm;
      const parts = String(item.partOfSpeech).split(/[\\/,]/).map((part) => part.trim());
      if (item.language === 'en-US') {
        return parts.includes('noun') && typeof item.plural === 'string' ? item.plural : null;
      }
      if (item.participleI && item.participleII) return item.participleI + ' / ' + item.participleII;
      if (parts.includes('noun')) {
        return typeof item.plural === 'string' && item.plural.trim() ? item.plural : null;
      }
      return parts.includes('adjective') ? getAdjectiveSuperlative(item.word) : null;
    };
    function renderWordsCard(item, index) {
      const parts = String(item.partOfSpeech).split(/[\/,]/).map((part) => part.trim());
      const pos = parts[0];
      const posLabels = {
        noun: 'Существительное',
        verb: 'Глагол',
        'modal verb': 'Модальный глагол',
        'modal verb': 'Модальный глагол',
        adjective: 'Прилагательное',
        adverb: 'Наречие',
        phrase: 'Выражение',
        preposition: 'Предлог',
        conjunction: 'Союз',
        pronoun: 'Местоимение',
        numeral: 'Числительное',
        number: 'Число',
      };
      const synonyms = item.synonyms.map((synonym) => escapeHtml(synonym.word)
        + (synonym.translation ? ' — ' + escapeHtml(synonym.translation) : '')).join('; ');
      const forms = item.participleI
        ? '<div class="word-detail"><span class="word-detail-label">Partizip I · Partizip II</span><p class="word-detail-value" lang="de">' + escapeHtml(item.participleI) + ' · ' + escapeHtml(item.participleII) + '</p></div>'
        : item.plural !== undefined
          ? '<div class="word-detail"><span class="word-detail-label">Множественное число</span><p class="word-detail-value" lang="de">' + escapeHtml(item.plural || (item.pluralNote === 'обычно не употребляется' ? 'обычно не употребляется' : 'форма не указана')) + '</p></div>'
          : '';
      const plural = item.plural || (item.pluralNote === 'обычно не употребляется' ? 'обычно не употребляется' : 'форма не указана');
      const superlative = parts.includes('adjective') ? getAdjectiveSuperlative(item.word) : null;
      const formSummary = item.participleI
        ? '<span lang="de">' + escapeHtml(item.participleI) + ' / ' + escapeHtml(item.participleII) + '</span>'
        : parts.includes('noun')
          ? '<span lang="de">' + escapeHtml(plural) + '</span>'
          : superlative
            ? '<span lang="de">' + escapeHtml(superlative) + '</span>'
            : escapeHtml(posLabels[pos] || item.partOfSpeech);
      return '<section class="auto-card words-card" aria-label="Информация о слове">'
        + '<div class="words-card-header">'
        + '<button class="button" type="button" data-action="auto-previous" aria-label="Предыдущее слово" title="Предыдущее слово"' + (index === 0 ? ' disabled' : '') + '>‹ Назад</button>'
        + '<button class="button" type="button" data-action="auto-toggle" aria-pressed="' + state.autoEnabled + '" aria-label="' + (state.autoEnabled ? 'Остановить' : 'Запустить') + ' автовоспроизведение"' + (canSynthesizeSpeech ? '' : ' disabled') + '>' + (state.autoEnabled ? 'Стоп авто' : 'Старт авто') + '</button>'
        + '</div>'
        + '<p class="auto-german" lang="de">' + escapeHtml(item.de) + '</p>'
        + '<p class="words-pos">' + formSummary + '</p>'
        + '<div class="words-details">'
        + '<div class="word-detail"><span class="word-detail-label">Перевод</span><p class="word-detail-value" lang="ru">' + escapeHtml(item.ru) + '</p></div>'
        + (synonyms ? '<div class="word-detail"><span class="word-detail-label">Синонимы</span><p class="word-detail-value">' + synonyms + '</p></div>' : '')
        + forms
        + '<div class="word-detail"><span class="word-detail-label">Пример</span><p class="word-detail-value word-example-de" lang="de">' + escapeHtml(item.sentenceDe) + '</p><p class="word-detail-value" lang="ru">' + escapeHtml(item.sentenceRu) + '</p></div>'
        + '</div></section>';
    }
    function renderEnglishWordsCard(item, index) {
      const parts = String(item.partOfSpeech).split(/[\/,]/).map((part) => part.trim());
      const posLabels = {
        noun: 'Существительное',
        verb: 'Глагол',
        adjective: 'Прилагательное',
        adverb: 'Наречие',
        preposition: 'Предлог',
        conjunction: 'Союз',
        pronoun: 'Местоимение',
        interjection: 'Междометие',
        phrase: 'Выражение',
      };
      const synonyms = item.synonyms.map((synonym) => escapeHtml(synonym.word)
        + (synonym.translation ? ' — ' + escapeHtml(synonym.translation) : '')).join('; ');
      const isVerb = parts.includes('verb') || parts.includes('modal verb');
      const isNoun = parts.includes('noun');
      const verbForms = item.pastSimple && item.pastParticiple
        ? '<div class="word-detail"><span class="word-detail-label">2-я и 3-я формы</span><p class="word-detail-value" lang="en">' + escapeHtml(item.pastSimple) + ' · ' + escapeHtml(item.pastParticiple) + '</p></div>'
        : item.pastForm
          ? '<div class="word-detail"><span class="word-detail-label">' + (parts.includes('modal verb') ? 'Форма прошедшего времени' : 'Форма Past Simple / Past Participle') + '</span><p class="word-detail-value" lang="en">' + escapeHtml(item.pastForm) + '</p></div>'
          : '';
      const pluralValue = item.plural || item.pluralNote || 'форма не указана';
      const pluralLanguage = item.plural ? 'en' : 'ru';
      const plural = isNoun
        ? '<div class="word-detail"><span class="word-detail-label">Множественное число</span><p class="word-detail-value" lang="' + pluralLanguage + '">' + escapeHtml(pluralValue) + '</p></div>'
        : '';
      const formSummary = isVerb
        ? item.pastSimple && item.pastParticiple
          ? '<span lang="en">' + escapeHtml(item.pastSimple) + ' / ' + escapeHtml(item.pastParticiple) + '</span>'
          : item.pastForm
            ? '<span lang="en">' + escapeHtml(item.pastForm) + '</span>'
            : parts.includes('modal verb') ? 'Модальный глагол' : 'Глагол'
        : isNoun
          ? '<span lang="en">' + escapeHtml(pluralValue) + '</span>'
          : escapeHtml(posLabels[parts[0]] || item.partOfSpeech);
      return '<section class="auto-card words-card" aria-label="Информация об английском слове">'
        + '<div class="words-card-header">'
        + '<button class="button" type="button" data-action="auto-previous" aria-label="Предыдущее слово" title="Предыдущее слово"' + (index === 0 ? ' disabled' : '') + '>‹ Назад</button>'
        + '<button class="button" type="button" data-action="auto-toggle" aria-pressed="' + state.autoEnabled + '" aria-label="' + (state.autoEnabled ? 'Остановить' : 'Запустить') + ' автовоспроизведение"' + (canSynthesizeSpeech ? '' : ' disabled') + '>' + (state.autoEnabled ? 'Стоп авто' : 'Старт авто') + '</button>'
        + '</div>'
        + '<p class="auto-german" lang="en">' + escapeHtml(item.de) + '</p>'
        + '<p class="words-pos">' + formSummary + '</p>'
        + '<div class="words-details">'
        + '<div class="word-detail"><span class="word-detail-label">Перевод</span><p class="word-detail-value" lang="ru">' + escapeHtml(item.ru) + '</p></div>'
        + (synonyms ? '<div class="word-detail"><span class="word-detail-label">Синонимы</span><p class="word-detail-value">' + synonyms + '</p></div>' : '')
        + verbForms + plural
        + '<div class="word-detail"><span class="word-detail-label">Пример</span><p class="word-detail-value word-example-de" lang="en">' + escapeHtml(item.sentenceDe) + '</p><p class="word-detail-value" lang="ru">' + escapeHtml(item.sentenceRu) + '</p></div>'
        + '</div></section>';
    }
    function renderVerbPrepositionsCard(item, index) {
      return '<section class="auto-card words-card" aria-label="Глагол с управляемым предлогом">'
        + '<div class="words-card-header">'
        + '<button class="button" type="button" data-action="auto-previous" aria-label="Предыдущий глагол" title="Предыдущий глагол"' + (index === 0 ? ' disabled' : '') + '>‹ Назад</button>'
        + '<button class="button" type="button" data-action="auto-toggle" aria-pressed="' + state.autoEnabled + '" aria-label="' + (state.autoEnabled ? 'Остановить' : 'Запустить') + ' автовоспроизведение"' + (canSynthesizeSpeech ? '' : ' disabled') + '>' + (state.autoEnabled ? 'Стоп авто' : 'Старт авто') + '</button>'
        + '</div>'
        + '<p class="auto-german" lang="de">' + escapeHtml(item.de) + '</p>'
        + '<p class="words-pos">' + escapeHtml(item.caseLabel) + '</p>'
        + '<div class="words-details">'
        + '<div class="word-detail"><span class="word-detail-label">Перевод</span><p class="word-detail-value" lang="ru">' + escapeHtml(item.ru) + '</p></div>'
        + '<div class="word-detail"><span class="word-detail-label">Пример</span><p class="word-detail-value word-example-de" lang="de">' + escapeHtml(item.sentenceDe) + '</p><p class="word-detail-value" lang="ru">' + escapeHtml(item.sentenceRu) + '</p></div>'
        + '</div></section>';
    }
    function scrollToPracticeProgress() {
      const progress = app.querySelector('[data-practice-progress]');
      if (progress && typeof progress.scrollIntoView === 'function') {
        progress.scrollIntoView({ block: 'start' });
      }
    }
    function renderAutoLesson(section, index) {
      const item = section.items[index];
      const isWords = isWordsSection(section);
      const isEnglishWords = section.id === WORDS_EN_SECTION.id;
      const isVerbPrepositions = isVerbPrepositionsSection(section);
      const homeLevel = isEnglishWords
        ? 'Words EN'
        : isVerbPrepositions ? 'Глаголы + предлоги' : 'Words DE';
      const kind = isVerbPrepositions
        ? 'ГЛАГОЛ + ПРЕДЛОГ'
        : isWords
          ? isEnglishWords ? 'СЛОВО / ФРАЗОВЫЙ ГЛАГОЛ' : 'СЛОВО'
        : section.type === 'vocabulary' ? 'СЛОВО ИЛИ ВЫРАЖЕНИЕ' : 'ФРАЗА';
      app.innerHTML = renderHeader()
        + '<button class="back" type="button" data-action="' + (isWords ? 'words-home' : 'auto-home') + '" data-level="' + homeLevel + '">‹  ' + (isWords ? homeLevel : 'Все темы Auto') + '</button>'
        + '<section class="lesson-heading"><p class="eyebrow">' + (isVerbPrepositions ? 'VERB MIT PRÄPOSITION' : isWords ? (isEnglishWords ? 'WORDS EN' : 'WORDS DE') : 'AUTO') + ' · ' + kind + '</p><h1>' + escapeHtml(section.titleRu) + '</h1><p class="body-copy">' + escapeHtml(section.titleDe) + '</p></section>'
        + '<section class="trainer-heading" data-practice-progress><div><p class="label">ПРАКТИКА</p></div><span class="progress-text">' + (index + 1) + ' / ' + section.items.length + '</span></section>'
        + '<div class="progress-track" role="progressbar" aria-label="Прогресс темы ' + (isWords ? homeLevel : 'Auto') + '" aria-valuemin="1" aria-valuemax="' + section.items.length + '" aria-valuenow="' + (index + 1) + '"><div class="progress-fill" style="width:' + ((index + 1) / section.items.length * 100) + '%"></div></div>'
        + renderAutoSettings(isWords && !isVerbPrepositions, isEnglishWords)
        + (isVerbPrepositions
          ? renderVerbPrepositionsCard(item, index)
          : isEnglishWords
            ? renderEnglishWordsCard(item, index)
            : isWords
              ? renderWordsCard(item, index)
              : '<section class="auto-card" aria-label="Немецкий элемент, перевод и пример"><div class="words-card-header"><button class="button" type="button" data-action="auto-previous" aria-label="Предыдущий элемент" title="Предыдущий элемент"' + (index === 0 ? ' disabled' : '') + '>‹ Назад</button><button class="button" type="button" data-action="auto-toggle" aria-pressed="' + state.autoEnabled + '" aria-label="' + (state.autoEnabled ? 'Остановить' : 'Запустить') + ' автовоспроизведение"' + (canSynthesizeSpeech ? '' : ' disabled') + '>' + (state.autoEnabled ? 'Стоп авто' : 'Старт авто') + '</button></div><p class="auto-german" lang="de">' + escapeHtml(item.de) + '</p><p class="auto-russian" lang="ru">' + escapeHtml(item.ru) + '</p><p class="auto-example-label">Пример</p><p class="auto-example" lang="de">' + escapeHtml(item.sentenceDe) + '</p></section>')
        + '<p class="auto-status" role="status">' + escapeHtml(state.autoSpeechStatus) + '</p>'
        + '<aside class="exercise-action-bar auto-action-bar" aria-label="Управление озвучиванием">'
        + '<button class="button primary" type="button" data-action="auto-next">Дальше</button>'
        + '</aside>';
      scrollToPracticeProgress();
    }
    function renderAutoCompletion(section) {
      app.innerHTML = renderHeader()
        + '<button class="back" type="button" data-action="auto-home">‹  Все темы Auto</button>'
        + '<section class="info-card auto-done"><p class="eyebrow">ТЕМА ЗАВЕРШЕНА</p><h2>' + escapeHtml(section.titleRu) + '</h2><p>Ты прошёл все ' + section.items.length + ' элементов темы.</p>'
        + '<div class="auto-done-actions"><button class="button primary" type="button" data-action="auto-repeat">Повторить тему</button><button class="button" type="button" data-action="auto-home">К темам Auto</button></div></section>';
    }
    function renderLesson(topic, index) {
      const exercise = topic.exercises[index];
      const examples = topic.examples.map((example) => '<p class="example">' + escapeHtml(example) + '</p>').join('');
      const grammarTables = (topic.grammarTables || []).map((table) =>
        '<div class="grammar-table-scroll" role="region" aria-label="' + escapeHtml(table.caption) + '" tabindex="0"><table class="grammar-table"><caption>' + escapeHtml(table.caption) + '</caption><thead><tr>'
        + table.headers.map((header) => '<th scope="col">' + escapeHtml(header) + '</th>').join('')
        + '</tr></thead><tbody>'
        + table.rows.map((row) => '<tr>' + row.map((cell) => '<td>' + escapeHtml(cell) + '</td>').join('') + '</tr>').join('')
        + '</tbody></table></div>',
      ).join('');
      const reference = topic.reference
        ? '<a class="reference" href="' + escapeHtml(topic.reference.url) + '" target="_blank" rel="noopener noreferrer">Полезно на английском: ' + escapeHtml(topic.reference.label) + '</a>'
        : '';
      const selectedWords = state.selected.map((optionIndex) => {
        const word = exercise.options[optionIndex];
        return '<button class="answer-word" type="button" data-action="remove" data-index="' + optionIndex + '" aria-label="Убрать слово ' + escapeHtml(word) + '"' + (state.feedback ? ' disabled' : '') + '>' + escapeHtml(word) + '</button>';
      }).join(' ');
      const answer = state.selected.length
        ? '<div class="words">' + selectedWords + '</div>'
        : '<span class="placeholder">Нажимай на слова ниже, чтобы собрать ответ</span>';
      const options = exercise.options.map((word, optionIndex) => {
        const selected = state.selected.includes(optionIndex);
        return '<button class="word" type="button" data-action="add" data-index="' + optionIndex + '" aria-label="Добавить слово ' + escapeHtml(word) + '"' + (selected || state.feedback ? ' disabled' : '') + '>' + escapeHtml(word) + '</button>';
      }).join('');
      const speechControls = '<div class="speech-controls"><button class="button speech-button" type="button" data-action="speak"' + (SpeechRecognition ? '' : ' disabled') + '>' + (state.speechListening ? 'Остановить запись' : '🎙 Сказать предложение') + '</button><button class="button play-answer-button" type="button" data-action="play-answer" aria-label="Воспроизвести правильный ответ" title="Воспроизвести правильный ответ"' + (canSynthesizeSpeech && state.hasAttempted ? '' : ' disabled') + '>🔊</button></div>' + (state.speechStatus ? '<p class="speech-status" role="status">' + escapeHtml(state.speechStatus) + '</p>' : '');
      let feedback = '';
      if (state.feedback) {
        const isCorrect = state.feedback === 'correct';
        feedback = '<div class="feedback ' + (isCorrect ? 'correct' : 'incorrect') + '" role="status"><strong>' + (isCorrect ? 'Верно! Отличная работа.' : 'Пока не совпало') + '</strong>' + (isCorrect ? '<p>Порядок слов и форма глагола верны.</p>' : '<p>Правильный ответ:</p><p class="correct-answer">' + escapeHtml(exercise.answer) + '</p>') + '</div>';
      }
      const actionLabel = state.feedback
        ? index < topic.exercises.length - 1 ? 'Дальше' : 'К темам'
        : 'Проверить ответ';
      const action = '<aside class="exercise-action-bar" aria-label="Управление упражнением">' + speechControls + '<button class="button primary" type="button" data-action="primary">' + actionLabel + '</button></aside>';
      app.innerHTML = renderHeader()
        + '<button class="back" type="button" data-action="home">‹  Все темы</button>'
        + '<section class="lesson-heading"><p class="eyebrow">' + escapeHtml(topic.level) + ' · ГРАММАТИКА</p><h1>' + escapeHtml(topic.title) + '</h1><p class="body-copy">' + escapeHtml(topic.explanation) + '</p></section>'
        + '<section class="info-card"><p class="label">ПРИМЕРЫ</p>' + examples + grammarTables
        + '<div class="tip"><strong>Лайфхак</strong><p>' + escapeHtml(topic.tip) + '</p></div>' + reference + '</section>'
        + '<section class="trainer-heading"><div><p class="label">ТРЕНАЖЁР</p><h2>Собери предложение</h2></div><span class="progress-text">' + (index + 1) + ' / ' + topic.exercises.length + '</span></section>'
        + '<div class="progress-track" role="progressbar" aria-label="Прогресс темы" aria-valuemin="1" aria-valuemax="' + topic.exercises.length + '" aria-valuenow="' + (index + 1) + '"><div class="progress-fill" style="width:' + ((index + 1) / topic.exercises.length * 100) + '%"></div></div>'
        + '<section class="exercise-card"><p class="prompt-label">Переведи на немецкий</p><p class="prompt">' + escapeHtml(exercise.prompt) + '</p>'
        + '<div class="answer-area" aria-label="Твой ответ">' + answer + '</div><div class="words">' + options + '</div>' + feedback + '</section>'
        + '<nav class="navigation" aria-label="Упражнения"><button class="button" type="button" data-action="previous"' + (index === 0 ? ' disabled' : '') + '>Назад</button>'
        + '</nav>' + action;
    }
    function render() {
      const route = currentRoute();
      const autoRoute = currentAutoRoute();
      const autoListRoute = currentAutoListRoute();
      app.classList.toggle('lesson-page', Boolean(route) || Boolean(autoRoute) || Boolean(autoListRoute));
      app.classList.toggle('auto-page', Boolean(autoRoute));
      if (autoRoute) {
        state.level = autoRoute.section.id === WORDS_EN_SECTION.id
          ? 'Words EN'
          : autoRoute.isVerbPrepositions
            ? 'Глаголы + предлоги'
          : autoRoute.isWords ? 'Words DE' : 'Auto';
        if (autoRoute.isWords && !autoRoute.completed) {
          saveWordsPosition(autoRoute.section, autoRoute.index);
        }
        if (state.autoSectionId !== autoRoute.section.id) {
          stopAutoPlayback();
          state.autoSectionId = autoRoute.section.id;
          loadAutoSettings(autoRoute.section);
          state.autoItemId = null;
        }
        if (autoRoute.completed) {
          state.autoItemId = null;
          renderAutoCompletion(autoRoute.section);
          return;
        }
        const item = autoRoute.section.items[autoRoute.index];
        if (state.autoItemId !== item.id) {
          stopAutoPlayback();
          state.autoItemId = item.id;
          startAutoPlayback(autoRoute.section, autoRoute.index);
        }
        renderAutoLesson(autoRoute.section, autoRoute.index);
        return;
      }
      app.classList.remove('auto-page');
      if (state.autoSectionId) {
        stopAutoPlayback();
        state.autoSectionId = null;
        state.autoItemId = null;
      }
      if (autoListRoute) {
        state.level = 'Auto';
        renderAutoList(autoListRoute.section, autoListRoute.itemId);
        return;
      }
      if (!route) {
        if (location.hash && location.hash !== '#/' && location.hash !== '#') {
          location.hash = '#/';
          return;
        }
        state.selected = [];
        state.feedback = null;
        renderHome();
        return;
      }
      if (route.topic.exercises[route.index].id !== state.exerciseId) {
        stopSpeechRecognition();
        state.selected = [];
        state.feedback = null;
        state.hasAttempted = false;
        state.exerciseId = route.topic.exercises[route.index].id;
        state.speechStatus = SpeechRecognition
          ? ''
          : 'Голосовой ввод не поддерживается этим браузером. Можно выбрать слова вручную.';
      }
      renderLesson(route.topic, route.index);
    }
    app.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-action]');
      if (!button || button.disabled) return;
      const route = currentRoute();
      switch (button.dataset.action) {
        case 'level': {
          state.level = button.dataset.level;
          renderHome();
          const topicList = app.querySelector('[data-topic-list]');
          if (topicList) topicList.scrollIntoView({ block: 'start', behavior: 'smooth' });
          break;
        }
        case 'open': {
          const topic = TOPICS.find((item) => item.id === button.dataset.topic);
          if (topic) {
            stopAutoPlayback();
            stopSpeechRecognition();
            state.exerciseSets[topic.id] = pickExerciseSet(topic.id, topic.exercises);
            goToExercise(topic.id, 0);
            window.scrollTo(0, 0);
          }
          break;
        }
        case 'auto-open':
          openAutoSection(button.dataset.section);
          break;
        case 'words-open':
          openWords();
          break;
        case 'words-en-open':
          openWords(null, WORDS_EN_SECTION);
          break;
        case 'words-search-open':
          state.autoSearchQuery = '';
          if (button.dataset.deck === VERB_PREPOSITIONS_SECTION.id) {
            openVerbPrepositions(Number.parseInt(button.dataset.index, 10));
          } else {
            openWords(
              Number.parseInt(button.dataset.index, 10),
              button.dataset.deck === WORDS_EN_SECTION.id ? WORDS_EN_SECTION : WORDS_SECTION,
            );
          }
          break;
        case 'verb-prepositions-open':
          openVerbPrepositions();
          break;
        case 'auto-list-open':
          openAutoList(button.dataset.section);
          window.scrollTo(0, 0);
          break;
        case 'auto-search-open':
          state.autoSearchQuery = '';
          openAutoList(button.dataset.section, button.dataset.item);
          break;
        case 'auto-home':
          returnToAutoTopics();
          break;
        case 'words-home':
          returnToWordsHome(button.dataset.level || 'Words DE');
          break;
        case 'auto-next': {
          const autoRoute = currentAutoRoute();
          if (autoRoute && !autoRoute.completed) {
            goToAutoItem(autoRoute.section.id, autoRoute.index + 1);
          }
          break;
        }
        case 'auto-previous': {
          const autoRoute = currentAutoRoute();
          if (autoRoute && !autoRoute.completed && autoRoute.index > 0) {
            state.autoEnabled = false;
            saveAutoSettings(getAutoSettingsStorageKey(autoRoute.section));
            goToAutoItem(autoRoute.section.id, autoRoute.index - 1);
          }
          break;
        }
        case 'auto-toggle': {
          const autoRoute = currentAutoRoute();
          if (autoRoute && !autoRoute.completed) {
            setAutoPlaybackEnabled(!state.autoEnabled, autoRoute);
          }
          break;
        }
        case 'auto-repeat': {
          const autoRoute = currentAutoRoute();
          if (autoRoute && autoRoute.completed) openAutoSection(autoRoute.section.id);
          break;
        }
        case 'home':
          stopAutoPlayback();
          stopSpeechRecognition();
          goHome();
          break;
        case 'clear-progress':
          if (window.confirm('Очистить весь сохранённый прогресс по темам?')) {
            progressStore.clear();
            window.localStorage.removeItem(AUTO_ROUNDS_STORAGE_KEY);
            window.localStorage.removeItem(WORDS_POSITION_STORAGE_KEY);
            window.localStorage.removeItem(WORDS_EN_POSITION_STORAGE_KEY);
            window.localStorage.removeItem(VERB_PREPOSITIONS_POSITION_STORAGE_KEY);
            renderHome();
          }
          break;
        case 'speak':
          if (state.speechListening) {
            stopSpeechRecognition();
            state.speechStatus = 'Запись остановлена.';
            render();
          } else {
            startSpeechRecognition();
          }
          break;
        case 'play-answer':
          playCorrectAnswer();
          break;
        case 'add':
          state.selected.push(Number(button.dataset.index));
          state.feedback = null;
          render();
          break;
        case 'remove':
          state.selected = state.selected.filter((index) => index !== Number(button.dataset.index));
          state.feedback = null;
          render();
          break;
        case 'primary': {
          if (!route) break;
          if (state.feedback) {
            if (route.index < route.topic.exercises.length - 1) {
              stopSpeechRecognition();
              goToExercise(route.topic.id, route.index + 1);
            } else {
              stopSpeechRecognition();
              goHome();
            }
            break;
          }
          const exercise = route.topic.exercises[route.index];
          const words = state.selected.map((index) => exercise.options[index]);
          progressStore.markCompleted(route.topic.id, exercise.id);
          state.hasAttempted = true;
          state.feedback = answersMatch(words, exercise.answer, exercise.options) ? 'correct' : 'incorrect';
          render();
          break;
        }
        case 'previous':
          if (!route) break;
          stopSpeechRecognition();
          goToExercise(route.topic.id, route.index - 1);
          break;
      }
    });
    app.addEventListener('change', (event) => {
      const control = event.target;
      if (!control.matches('input[data-auto-control]')) return;
      const autoRoute = currentAutoRoute();
      if (!autoRoute || autoRoute.completed) return;
      if (control.dataset.autoControl === 'auto') {
        setAutoPlaybackEnabled(control.checked, autoRoute);
        return;
      } else if (control.dataset.autoControl === 'russian') {
        const shouldReplay = control.checked && !state.autoRussianEnabled && state.autoSpeechCompleted;
        state.autoRussianEnabled = control.checked;
        if (shouldReplay) startAutoPlayback(autoRoute.section, autoRoute.index);
      } else if (control.dataset.autoControl === 'example') {
        state.autoExampleEnabled = control.checked;
      } else if (control.dataset.autoControl === 'forms') {
        const shouldReplay = control.checked && !state.autoFormsEnabled && state.autoSpeechCompleted;
        state.autoFormsEnabled = control.checked;
        if (shouldReplay) startAutoPlayback(autoRoute.section, autoRoute.index);
      }
      saveAutoSettings(getAutoSettingsStorageKey(autoRoute.section));
      render();
    });
    app.addEventListener('input', (event) => {
      const control = event.target;
      if (control.matches('input[data-auto-search]')) {
        state.autoSearchQuery = control.value;
        const results = app.querySelector('[data-auto-search-results]');
        if (results) results.innerHTML = renderAutoSearchResults(state.autoSearchQuery);
      } else if (control.matches('input[data-auto-control="interval"]')) {
        state.autoIntervalMs = Number(control.value);
        const output = app.querySelector('[data-auto-interval-output]');
        if (output) output.textContent = state.autoIntervalMs + ' мс';
        const autoRoute = currentAutoRoute();
        if (autoRoute && !autoRoute.completed && state.autoEnabled && state.autoSpeechCompleted) {
          scheduleAutoAdvance(autoRoute.section, autoRoute.index);
        }
        const route = currentAutoRoute();
        saveAutoSettings(route ? getAutoSettingsStorageKey(route.section) : AUTO_SETTINGS_STORAGE_KEY);
      } else if (control.matches('input[data-auto-control="rate"]')) {
        state.autoSpeechRate = Number(control.value);
        const output = app.querySelector('[data-auto-rate-output]');
        if (output) output.textContent = state.autoSpeechRate + '×';
        const route = currentAutoRoute();
        saveAutoSettings(route ? getAutoSettingsStorageKey(route.section) : AUTO_SETTINGS_STORAGE_KEY);
      } else {
        return;
      }
    });
    window.addEventListener('hashchange', render);
    render();
  </script>
</body>
</html>
`;

const outputPath = path.join(root, 'index.html');
writeFileSync(outputPath, output, 'utf8');
console.log(`Created ${path.relative(root, outputPath)} with 8 A2 topics at 50 exercises, 20 B1/B2 topics at 100 exercises, 500 pronoun exercises, ${wordsDeDictionary.words.length} Words DE entries, and ${wordsEnDictionary.words.length} Words EN entries.`);
