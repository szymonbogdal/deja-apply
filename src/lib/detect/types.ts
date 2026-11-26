export type Confidence = 'high' | 'medium' | 'low';

export interface DetectedOffer {
  card: Element;
  url?: string;
  title: Element;
  company?: Element;
}

export interface ListDetection {
  offers: DetectedOffer[];
  confidence: { cards: Confidence; title: Confidence; company: Confidence | null };
}
