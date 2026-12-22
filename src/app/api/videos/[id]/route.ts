import { TaskFailedError, TaskTimedOutError } from '@runwayml/sdk';
import { checkAccess, errorResponse, getRunway, missingKey, runwayError } from '@/lib/server';
import { getTour } from '@/lib/tours';
import { hasVideo, isVideoId, removeVideo, saveVideo, videoUrl } from '@/lib/video-store';

export const maxDuration = 60;

type Context = { params: Promise<{ id: string }> };

async function readTarget(request: Request, { params }: Context) {
  const { id } = await params;
  const slug = new URL(request.url).searchParams.get('tour') ?? '';
  return isVideoId(id) && getTour(slug) ? { id, slug } : null;
}

/**
 * Waits up to about 20 seconds for a video, then saves it to its tour. If it is still
 * being made, the browser asks again with the same ID, so no request has to stay open
 * for the whole job.
 */
export async function GET(request: Request, context: Context) {
  const denied = checkAccess(request);
  if (denied) return denied;

  const target = await readTarget(request, context);
  if (!target) return errorResponse(400, 'Unknown tour or video ID.');
  const { id, slug } = target;
  const done = () => Response.json({ status: 'done', url: videoUrl(slug, id) });

  if (await hasVideo(slug, id)) return done();

  const runway = getRunway();
  if (!runway) return missingKey();

  let output: string[];
  try {
    ({ output } = await runway.tasks
      .retrieve(id)
      .waitForTaskOutput({ timeout: 20_000, abortSignal: request.signal }));
  } catch (error) {
    if (error instanceof TaskTimedOutError) return Response.json({ status: 'working' });
    if (error instanceof TaskFailedError) {
      console.error('Runway task failed:', error.taskDetails);
      return Response.json({
        status: 'failed',
        error: 'Runway could not make this video. Try a different photo or prompt.',
      });
    }
    return runwayError(error);
  }

  try {
    await saveVideo(slug, id, output[0]);
    return done();
  } catch (error) {
    console.error('Saving the video failed:', error);
    return errorResponse(500, 'The video is ready but could not be saved. Checking again is free.');
  }
}

/** Takes a video off its tour page and deletes the saved file. */
export async function DELETE(request: Request, context: Context) {
  const denied = checkAccess(request);
  if (denied) return denied;

  const target = await readTarget(request, context);
  if (!target) return errorResponse(400, 'Unknown tour or video ID.');

  try {
    await removeVideo(target.slug, target.id);
    return Response.json({ status: 'removed' });
  } catch (error) {
    console.error('Removing the video failed:', error);
    return errorResponse(500, 'The video could not be removed.');
  }
}
