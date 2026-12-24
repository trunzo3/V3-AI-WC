export const answerPattern: RegExp;
export function escapeText(text: string): string;
export function richAnswers(
  html: string,
  lookup: (ref: string, key: string) => string | undefined,
): string;
