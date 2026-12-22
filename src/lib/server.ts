import { createHash, timingSafeEqual } from 'node:crypto';
import RunwayML from '@runwayml/sdk';

export const errorResponse = (status: number, error: string) =>
  Response.json({ error }, { status });

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Returns an error response if the caller may not use the studio, otherwise null. */
export function checkAccess(request: Request): Response | null {
  const password = process.env.STUDIO_PASSWORD;
  if (!password) {
    return process.env.NODE_ENV === 'production'
      ? errorResponse(503, 'Video making is off until STUDIO_PASSWORD is set on the server.')
      : null;
  }
  const given = request.headers.get('x-studio-password') ?? '';
  // The browser URI-encodes the password, because headers cannot carry every character.
  return timingSafeEqual(digest(given), digest(encodeURIComponent(password)))
    ? null
    : errorResponse(401, 'That studio password is not right.');
}

/** Returns a client, or null when no API key is configured. */
export function getRunway(): RunwayML | null {
  return process.env.RUNWAYML_API_SECRET ? new RunwayML() : null;
}

export const missingKey = () =>
  errorResponse(503, 'RUNWAYML_API_SECRET is not set on the server. See the README.');

/** Turns an SDK error into a safe message, and logs the details on the server. */
export function runwayError(error: unknown): Response {
  console.error('Runway request failed:', error);
  if (error instanceof RunwayML.APIError) {
    if (error.status === 401 || error.status === 403) {
      return errorResponse(502, 'Runway rejected the API key. Check RUNWAYML_API_SECRET.');
    }
    if (error.status === 404) return errorResponse(404, 'Runway no longer has this video.');
    if (error.status === 429) {
      return errorResponse(429, 'Runway is at its request limit. Wait a little and try again.');
    }
    if (error.status === 400 || error.status === 422) {
      return errorResponse(400, 'Runway could not use that photo or prompt. Try changing them.');
    }
  }
  return errorResponse(502, 'Could not reach Runway. Try again shortly.');
}
