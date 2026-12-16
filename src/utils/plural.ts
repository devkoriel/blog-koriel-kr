/** The noun in the number that fits the count. The plural adds an s. */
export function nounFor(count: number, noun: string): string {
  return count === 1 ? noun : `${noun}s`;
}

/** A count with its noun: "1 post", "12 posts". */
export function counted(count: number, noun: string): string {
  return `${count} ${nounFor(count, noun)}`;
}
