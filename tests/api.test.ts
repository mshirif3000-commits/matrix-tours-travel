import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import RunwayML, { TaskFailedError, TaskTimedOutError } from '@runwayml/sdk';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DELETE, GET } from '@/app/api/videos/[id]/route';
import { POST } from '@/app/api/videos/route';
import { GET as GET_MEDIA } from '@/app/media/[slug]/[id]/route';
import { listVideos } from '@/lib/video-store';

const ID = '17f20503-6c24-4c16-946b-35dbbce2af2f';

const createEphemeral = vi.spyOn(RunwayML.Uploads.prototype, 'createEphemeral');
const create = vi.spyOn(RunwayML.ImageToVideo.prototype, 'create');
const retrieve = vi.spyOn(RunwayML.Tasks.prototype, 'retrieve');

let videoDir: string;

beforeEach(() => {
  videoDir = mkdtempSync(path.join(tmpdir(), 'videos-'));
  vi.stubEnv('VIDEO_DIR', videoDir);
  vi.stubGlobal('fetch', vi.fn(async () => new Response('0123456789')));
  vi.stubEnv('RUNWAYML_API_SECRET', 'test');
  vi.stubEnv('STUDIO_PASSWORD', 'pässword');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  createEphemeral.mockReset().mockResolvedValue({ uri: 'runway://photo' });
  create.mockReset().mockResolvedValue({ id: ID } as never);
  retrieve.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rmSync(videoDir, { recursive: true, force: true });
});

const headers = { 'x-studio-password': encodeURIComponent('pässword') };

function post(changes: Record<string, string | File> = {}, init: RequestInit = { headers }) {
  const body = new FormData();
  const fields = {
    photo: new File(['x'.repeat(512)], 'beach.jpg', { type: 'image/jpeg' }),
    prompt: 'Slow push forward',
    model: 'gen4_turbo',
    ratio: '1280:720',
    duration: '5',
    ...changes,
  };
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  return POST(new Request('http://test/api/videos', { method: 'POST', body, ...init }));
}

const call = (handler: typeof GET, id = ID, tour = 'kyoto', init: RequestInit = { headers }) =>
  handler(new Request(`http://test/api/videos/x?tour=${tour}`, init), {
    params: Promise.resolve({ id }),
  });
const get = (id?: string, tour?: string) => call(GET, id, tour);

const media = (range?: string, slug = 'kyoto', id = ID) =>
  GET_MEDIA(new Request('http://test/', { headers: range ? { range } : {} }), {
    params: Promise.resolve({ slug, id }),
  });

const waitResult = (waitForTaskOutput: () => Promise<unknown>) =>
  retrieve.mockReturnValue({ waitForTaskOutput } as never);

test('uploads the photo and starts one video, without retries', async () => {
  const response = await post();
  expect(response.status).toBe(202);
  expect(await response.json()).toEqual({ id: ID });
  expect(create).toHaveBeenCalledExactlyOnceWith(
    {
      model: 'gen4_turbo',
      promptImage: 'runway://photo',
      promptText: 'Slow push forward',
      ratio: '1280:720',
      duration: 5,
    },
    { maxRetries: 0 },
  );
});

test.each([
  ['a file that is not a photo', { photo: new File(['x'], 'a.txt', { type: 'text/plain' }) }],
  ['a tiny file', { photo: new File(['x'], 'a.jpg', { type: 'image/jpeg' }) }],
  ['an empty prompt', { prompt: ' ' }],
  ['a model that is not offered', { model: 'veo3.1' }],
  ['an inherited property name as a model', { model: 'toString' }],
  ['a length that is not offered', { duration: '60' }],
])('rejects %s before calling Runway', async (_name, changes) => {
  expect((await post(changes)).status).toBe(400);
  expect(createEphemeral).not.toHaveBeenCalled();
});

test('rejects a wrong password', async () => {
  expect((await post({}, {})).status).toBe(401);
  expect(create).not.toHaveBeenCalled();
});

test('stays off in production without a password', async () => {
  vi.stubEnv('STUDIO_PASSWORD', '');
  vi.stubEnv('NODE_ENV', 'production');
  expect((await post()).status).toBe(503);
  expect(create).not.toHaveBeenCalled();
});

test('explains a missing API key', async () => {
  vi.stubEnv('RUNWAYML_API_SECRET', '');
  expect((await post()).status).toBe(503);
});

const finished = () => waitResult(() => Promise.resolve({ output: ['https://cdn.test/video.mp4'] }));

test('saves a finished video to its tour, once', async () => {
  finished();
  const done = { status: 'done', url: `/media/kyoto/${ID}` };
  expect(await (await get()).json()).toEqual(done);
  expect(await (await get()).json()).toEqual(done);
  expect(fetch).toHaveBeenCalledExactlyOnceWith('https://cdn.test/video.mp4', expect.anything());
  expect(await listVideos('kyoto')).toMatchObject([{ id: ID }]);
  expect(await listVideos('santorini')).toEqual([]);
});

test('leaves nothing behind when a download fails, and can be tried again', async () => {
  finished();
  vi.mocked(fetch).mockResolvedValueOnce(new Response('expired', { status: 403 }));
  expect((await get()).status).toBe(500);
  expect(readdirSync(path.join(videoDir, 'kyoto'))).toEqual([]);
  expect((await get()).status).toBe(200);
});

test('serves saved videos, whole or in part', async () => {
  finished();
  await get();
  const whole = await media();
  expect([whole.status, await whole.text()]).toEqual([200, '0123456789']);
  for (const [range, text, header] of [
    ['bytes=2-4', '234', 'bytes 2-4/10'],
    ['bytes=7-', '789', 'bytes 7-9/10'],
    ['bytes=-2', '89', 'bytes 8-9/10'],
    ['bytes=5-99', '56789', 'bytes 5-9/10'],
  ]) {
    const part = await media(range);
    expect([part.status, await part.text(), part.headers.get('content-range')]).toEqual([206, text, header]);
  }
  expect((await media('bytes=10-')).status).toBe(416);
  expect((await media(undefined, '..')).status).toBe(404);
  expect((await media(undefined, 'kyoto', '../x')).status).toBe(404);
  expect((await media(undefined, 'santorini')).status).toBe(404);
});

test('removes a video only with the password', async () => {
  finished();
  await get();
  expect((await call(DELETE, ID, 'kyoto', {})).status).toBe(401);
  expect(await listVideos('kyoto')).toHaveLength(1);
  expect((await call(DELETE)).status).toBe(200);
  expect(await listVideos('kyoto')).toEqual([]);
});

test('reports unfinished and failed videos', async () => {
  waitResult(() => Promise.reject(new TaskTimedOutError({ id: ID, status: 'RUNNING' } as never)));
  expect(await (await get()).json()).toEqual({ status: 'working' });

  waitResult(() => Promise.reject(new TaskFailedError({ id: ID, status: 'FAILED', failure: 'x' } as never)));
  expect(await (await get()).json()).toMatchObject({ status: 'failed' });
});

test('rejects an unknown ID or tour', async () => {
  expect((await get('../organization')).status).toBe(400);
  expect((await get(ID, '..')).status).toBe(400);
  expect(retrieve).not.toHaveBeenCalled();
});
