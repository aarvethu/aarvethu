import raw from "./nila-qa.json";

/** One reviewed NILA Q&A row from NILA_500.xlsx (sheet "QA"). */
export interface NilaQAEntry {
  id: string;
  category: string;
  intent: string;
  questionTamil: string;
  answerTamil: string;
  question: string;
  answer: string;
  tanglish: string;
  keywords: string[];
  suggestedTab: string;
  referenceUrl: string;
  route: string;
  audience: string;
}

export const NILA_QA = raw as NilaQAEntry[];
