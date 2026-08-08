export type Severity = "pass" | "warn" | "fail";

export interface TagRow {
  key: string;
  label: string;
  value: string | null;
  severity: Severity;
  note: string;
}

export interface Warning {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
}

export interface ImageInfo {
  url: string | null;
  reachable: boolean | null;
  contentType: string | null;
  bytes: number | null;
}

export interface AnalysisResult {
  requestedUrl: string;
  finalUrl: string;
  fetchedAt: string;
  statusCode: number | null;
  title: string | null;
  description: string | null;
  canonical: string | null;
  favicon: string | null;
  siteName: string | null;
  locale: string | null;
  og: Record<string, string>;
  twitter: Record<string, string>;
  image: ImageInfo;
  tagRows: TagRow[];
  warnings: Warning[];
  score: {
    pass: number;
    warn: number;
    fail: number;
    total: number;
  };
  suggestedTags: string;
}

export interface AnalysisError {
  error: string;
  detail?: string;
}
