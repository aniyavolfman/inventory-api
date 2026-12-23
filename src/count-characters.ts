/** Counts Unicode code points, so that an emoji is not two characters. */
export function countCharacters(value: string): number {
  return [...value].length;
}
