import { useCallback, useState } from "react";

import type { AskPassword } from "../shared/pdfDocuments";

export interface Question {
  readonly name: string;
  readonly isRetry: boolean;
  readonly answer: (password: string | null) => void;
}

/** Turns the question of the PDF engine into a dialog. */
export function usePasswordQuestion() {
  const [question, setQuestion] = useState<Question | null>(null);
  const ask = useCallback<AskPassword>(
    (name, isRetry, signal) =>
      new Promise((resolve) => {
        const answer = (password: string | null) => {
          setQuestion(null);
          resolve(password);
        };
        signal?.addEventListener("abort", () => answer(null), { once: true });
        setQuestion({ name, isRetry, answer });
      }),
    [],
  );
  return { question, ask };
}
