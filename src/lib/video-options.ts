// Shared by the form and the API route. Prices and limits are from the Runway
// model list for this project; check them again before adding a model.
export const MODELS = {
  gen4_turbo: { label: 'Draft', creditsPerSecond: 5 },
  'gen4.5': { label: 'Final', creditsPerSecond: 12 },
} as const;

export const RATIOS = {
  '1280:720': 'Landscape',
  '720:1280': 'Portrait',
  '960:960': 'Square',
} as const;

export const DURATIONS = [5, 10] as const;
export const MAX_PROMPT_LENGTH = 1000;

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
// Runway rejects uploads under 512 bytes. The upper limit is ours; Runway allows 200 MB.
export const MIN_IMAGE_BYTES = 512;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export type ModelId = keyof typeof MODELS;
export type Ratio = keyof typeof RATIOS;

export const estimateCredits = (model: ModelId, seconds: number) =>
  MODELS[model].creditsPerSecond * seconds;
