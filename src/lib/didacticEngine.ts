import {
  DidacticConfig,
  Exercise,
  FlashcardItem,
  QuizMedia,
  QuizQuestion,
  MatchingPair,
  Zichtbaarheid,
} from "./types";
import { generateShortCode } from "./codes";
import { STANDAARD_TAAL } from "./spraak";

/**
 * Didactic Engine: Transformeert ruwe bron-inhoud (bijv. een woordenlijst)
 * automatisch in meerdere didactische oefenvormen (Single Source, Multiple Formats).
 */
export interface MateriaalOpties {
  /** Naam van de leraar, zoals cursisten die zien. */
  creatorName: string;
  /** Firebase-uid; hieraan hangt wie het materiaal mag wijzigen. */
  creatorId?: string;
  zichtbaarheid?: Zichtbaarheid;
  /** Bij zichtbaarheid 'groep': met welke vakgroep. */
  groepId?: string;
  /** Taal van de voorleesknop, bijvoorbeeld "fr-FR". Leeg = Nederlands. */
  spraakTaal?: string;
  /** Taal van de betekenis, als die niet Nederlands is. */
  betekenisTaal?: string;
  /** Keuzes voor de flashcards: welke kant eerst, en vanzelf voorlezen. */
  kaart?: Pick<DidacticConfig, "betekenisEerst" | "spreekVanzelf">;
}

/** Het juiste antwoord tussen hoogstens drie afleiders, door elkaar. Zonder lege of dubbele keuzes. */
function metAfleiders(juist: string, andere: string[]): { options: string[]; correctIndex: number } {
  const uniek = [...new Set(andere.filter((a) => a.trim() && a !== juist))];
  const afleiders = uniek.sort(() => 0.5 - Math.random()).slice(0, 3);
  const options = [juist, ...afleiders].sort(() => 0.5 - Math.random());
  return { options, correctIndex: options.indexOf(juist) };
}

export function generateExercisesFromWordList(
  title: string,
  wordItems: { word: string; translation: string; example?: string; beeld?: QuizMedia }[],
  opties: MateriaalOpties
): { flashcardExercise: Exercise; matchingExercise: Exercise; quizExercise: Exercise } {
  const { creatorName, creatorId, zichtbaarheid = "prive", groepId, spraakTaal, betekenisTaal } =
    opties;
  const config: DidacticConfig = {
    showImmediateFeedback: true,
    allowRetryMissed: true,
    enableGamification: false,
    spraakTaal,
    ...(betekenisTaal && betekenisTaal !== STANDAARD_TAAL && { betekenisTaal }),
  };
  const flashcards: FlashcardItem[] = wordItems.map((item, index) => ({
    id: `fc-${index}`,
    front: item.word,
    back: item.translation,
    exampleSentence: item.example,
    ...(item.beeld && { beeld: item.beeld }),
  }));

  const matchingPairs: MatchingPair[] = wordItems.map((item, index) => ({
    id: `mp-${index}`,
    left: item.word,
    right: item.translation,
    ...(item.beeld && { beeld: item.beeld }),
  }));

  const questions: QuizQuestion[] = wordItems.flatMap((item, index): QuizQuestion[] => {
    const anderen = wordItems.filter((_, idx) => idx !== index);

    /*
      Met een foto draait de vraag om: de cursist ziet de foto en kiest het woord. De foto
      bij de betekenis zetten zou het antwoord verklappen, en een begrip met alleen een foto
      heeft geen betekenis om uit te kiezen.
    */
    if (item.beeld) {
      const { options, correctIndex } = metAfleiders(item.word, anderen.map((i) => i.word));
      return [
        {
          id: `qz-${index}`,
          question: "Welk woord hoort bij deze foto?",
          media: {
            ...item.beeld,
            // De beschrijving mag het woord zelf niet verklappen.
            alt: item.beeld.alt || item.translation || "Foto bij een begrip uit de lijst",
          },
          options,
          correctAnswers: [correctIndex],
          type: "multiple_choice",
          explanation: item.translation
            ? `"${item.word}" betekent "${item.translation}".`
            : `Op de foto: "${item.word}".`,
        },
      ];
    }

    // Afleiders uit de andere betekenissen. Een begrip met alleen een foto heeft er geen.
    const { options, correctIndex } = metAfleiders(item.translation, anderen.map((i) => i.translation));
    // Staat dit begrip als enige met tekst tussen foto's, dan valt er niets te kiezen.
    if (options.length < 2 && wordItems.length > 1) return [];

    return [
      {
        id: `qz-${index}`,
        question: `Wat is de betekenis of vertaling van: "${item.word}"?`,
        options,
        correctAnswers: [correctIndex],
        type: "multiple_choice",
        explanation: `"${item.word}" betekent "${item.translation}".`,
      },
    ];
  });

  // Elke werkvorm zijn eigen code van zes tekens: dat is wat de cursist kan intypen.

  const flashcardExercise: Exercise = {
    id: `auto-fc-${Date.now()}`,
    title: `${title} — Flashcards`,
    description: `Actieve ophaalpraktijk (Retrieval Practice) voor ${title}.`,
    category: "language",
    didacticGoal: "automate",
    type: "flashcard",
    creatorName,
    creatorId,
    visibility: zichtbaarheid,
    ...(groepId && { groepId }),
    shareCode: generateShortCode(),
    tags: ["Woordenschat", title],
    content: { flashcards },
    didacticConfig: { ...config, ...opties.kaart },
    createdAt: new Date().toISOString().split("T")[0],
  };

  const matchingExercise: Exercise = {
    id: `auto-mp-${Date.now()}`,
    title: `${title} — Matching & Memory`,
    description: `Koppel de begrippen aan de juiste betekenis.`,
    category: "practice",
    didacticGoal: "automate",
    type: "matching",
    creatorName,
    creatorId,
    visibility: zichtbaarheid,
    ...(groepId && { groepId }),
    shareCode: generateShortCode(),
    tags: ["Matching", title],
    content: { matchingPairs },
    didacticConfig: config,
    createdAt: new Date().toISOString().split("T")[0],
  };

  const quizExercise: Exercise = {
    id: `auto-qz-${Date.now()}`,
    title: `${title} — Kennischeck Quiz`,
    description: `Meerkeuzevragen ter evaluatie van de kennis.`,
    category: "quiz",
    didacticGoal: "check",
    type: "quiz",
    creatorName,
    creatorId,
    visibility: zichtbaarheid,
    ...(groepId && { groepId }),
    shareCode: generateShortCode(),
    tags: ["Quiz", title],
    content: { questions },
    didacticConfig: config,
    createdAt: new Date().toISOString().split("T")[0],
  };

  return { flashcardExercise, matchingExercise, quizExercise };
}
