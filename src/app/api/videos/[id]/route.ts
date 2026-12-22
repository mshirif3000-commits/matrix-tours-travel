import { TaskFailedError, TaskTimedOutError } from '@runwayml/sdk';
import { checkAccess, errorResponse, getRunway, missingKey, runwayError } from '@/lib/server';

export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Waits up to about 20 seconds for a video. If it is still being made, the browser
 * asks again with the same ID, so no request has to stay open for the whole job.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = checkAccess(request);
  if (denied) return denied;

  const { id } = await params;
  if (!UUID.test(id)) return errorResponse(400, 'That is not a video ID.');

  const runway = getRunway();
  if (!runway) return missingKey();

  try {
    const task = await runway.tasks
      .retrieve(id)
      .waitForTaskOutput({ timeout: 20_000, abortSignal: request.signal });
    return Response.json({ status: 'done', url: task.output[0] });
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
}
