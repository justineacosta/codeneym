export type Entry = {
  id: string;
  project: string;
  kind: "decision" | "convention" | "fact" | "todo";
  text: string;
  ts: number;
};
export interface MemoryStore {
  put(e: Entry): void;
  search(
    project: string,
    query: string,
    limit: number,
  ): Array<{ id: string; text: string; score: number }>;
  close(): void;
}
