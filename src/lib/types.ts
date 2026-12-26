export interface Issue {
  id: string;
  selector: string;
  category: "dark-pattern" | "accessibility";
  rule: string;
  severity: "critical" | "warning";
  message: string;
  fixHint: string;
  citation?: string;
  reviewTag?: "needs human review" | "needs developer fix";
}

export interface AgentStep {
  agent: string;
  status: "done" | "fixed" | "warn";
  durationMs: number;
  summary: string;
  engine?: "gemini" | "rules";
}

export interface AuditResponse {
  sourceLabel: string;
  beforeHtml: string;
  afterHtml: string;
  beforeIssues: Issue[];
  afterIssues: Issue[];
  beforeScore: number;
  afterScore: number;
  steps: AgentStep[];
  selfCorrected: boolean;
}

export interface SamplePage {
  id: "ecommerce" | "college" | "saas";
  label: string;
  description: string;
  html: string;
}
