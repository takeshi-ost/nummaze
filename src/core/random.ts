export function hashSeed(seed: string): number {
  let h=2166136261; for (const c of seed) h=Math.imul(h ^ c.charCodeAt(0),16777619); return h >>> 0;
}
export function randomStep(state: number): [number, number] {
  const next=(state+0x6D2B79F5)>>>0; let t=next;
  t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61);
  return [((t^(t>>>14))>>>0)/4294967296,next];
}
export function seededRandom(seed: string): () => number {
  let state=hashSeed(seed); return () => {const [n,next]=randomStep(state); state=next; return n;};
}
