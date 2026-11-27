/** Identifies the PDF tool currently available in the app. */
export type ToolId = 'merge';

/** A selected local PDF and its verified size. */
export interface PdfInput {
  id: string;
  name: string;
  uri: string;
  sizeBytes: number;
}

/** Describes a successfully created PDF export. */
export interface ExportResult {
  fileName: string;
  sizeBytes: number;
  destination: 'saf' | 'share';
}

/** Subscription tier values reserved for the app's local feature gating. */
export type SubscriptionTier = 'free' | 'pro';
