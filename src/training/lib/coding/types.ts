export type Challenge = {
  title: string;
  level: string;
  topic: string;
  fn: string;
  params: string;
  description: string;
  detail: string;
  hint: string;
  constraints: string[];
  native?: {
    language: "java" | "typescript" | "angular";
    starter: string;
    detail: string;
    examples: Challenge["examples"];
  };
  schema?: string;
  examples: [unknown[], unknown, string][];
};
export type Result = {
  correct: boolean;
  status: string;
  ms: number;
  kb: number;
  hidden: boolean;
  actual?: string;
  error?: string;
  logs?: string;
};
export type Language =
  | "python"
  | "javascript"
  | "sql"
  | "java"
  | "typescript"
  | "angular";
export type Entry = {
  code: string;
  date: number;
  ms: number;
  passed: number;
  total: number;
  language: Language;
};
