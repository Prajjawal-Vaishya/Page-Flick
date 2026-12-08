import type { MarginStampId } from './types';

export interface MarginStampOption {
  id: MarginStampId;
  text: string;
}

export const MARGIN_STAMP_OPTIONS: readonly MarginStampOption[] = [
  { id: 'eraser', text: 'Watch the eraser!' },
  { id: 'bank', text: 'Bank off the rubber!' },
  { id: 'spine', text: 'Rigged spine!' },
  { id: 'luck', text: 'Pure luck' },
  { id: 'fast', text: 'Too fast' },
] as const;

const STAMP_MAP: Record<MarginStampId, string> = {
  eraser: 'Watch the eraser!',
  bank: 'Bank off the rubber!',
  spine: 'Rigged spine!',
  luck: 'Pure luck',
  fast: 'Too fast',
};

export function isValidMarginStampId(value: unknown): value is MarginStampId {
  return typeof value === 'string' && value in STAMP_MAP;
}

export function getMarginStampText(stampId: MarginStampId): string {
  return STAMP_MAP[stampId];
}
