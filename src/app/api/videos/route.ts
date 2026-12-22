import { checkAccess, errorResponse, getRunway, missingKey, runwayError } from '@/lib/server';
import {
  DURATIONS,
  IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_PROMPT_LENGTH,
  MIN_IMAGE_BYTES,
  MODELS,
  RATIOS,
  type ModelId,
  type Ratio,
} from '@/lib/video-options';

export const maxDuration = 60;

/** Uploads the photo to Runway and starts a video. Returns the task ID straight away. */
export async function POST(request: Request) {
  const denied = checkAccess(request);
  if (denied) return denied;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorResponse(400, 'Expected a form upload.');
  }

  const photo = form.get('photo');
  const promptText = String(form.get('prompt') ?? '').trim();
  const model = String(form.get('model'));
  const ratio = String(form.get('ratio'));
  const duration = Number(form.get('duration'));

  if (!(photo instanceof File) || photo.size === 0) return errorResponse(400, 'Choose a photo.');
  if (!IMAGE_TYPES.includes(photo.type)) {
    return errorResponse(400, 'The photo must be a JPEG, PNG or WebP file.');
  }
  if (photo.size < MIN_IMAGE_BYTES) return errorResponse(400, 'The photo file is too small.');
  if (photo.size > MAX_IMAGE_BYTES) return errorResponse(400, 'The photo is too large.');
  if (!promptText || promptText.length > MAX_PROMPT_LENGTH) {
    return errorResponse(400, `Write a prompt of up to ${MAX_PROMPT_LENGTH} characters.`);
  }
  if (
    !Object.hasOwn(MODELS, model) ||
    !Object.hasOwn(RATIOS, ratio) ||
    !DURATIONS.some((allowed) => allowed === duration)
  ) {
    return errorResponse(400, 'Unknown quality, shape or length.');
  }

  const runway = getRunway();
  if (!runway) return missingKey();

  try {
    const { uri } = await runway.uploads.createEphemeral({ file: photo });
    const task = await runway.imageToVideo.create(
      {
        model: model as ModelId,
        promptImage: uri,
        promptText,
        ratio: ratio as Ratio,
        duration,
      },
      // A retry after a lost response could start, and charge for, a second video.
      { maxRetries: 0 },
    );
    return Response.json({ id: task.id }, { status: 202 });
  } catch (error) {
    return runwayError(error);
  }
}
