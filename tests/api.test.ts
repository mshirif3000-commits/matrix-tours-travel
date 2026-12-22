import RunwayML, { TaskFailedError, TaskTimedOutError } from '@runwayml/sdk';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { GET } from '@/app/api/videos/[id]/route';
import { POST } from '@/app/api/videos/route';

const ID = '17f20503-6c24-4c16-946b-35dbbce2af2f';

const createEphemeral = vi.spyOn(RunwayML.Uploads.prototype, 'createEphemeral');
const create = vi.spyOn(RunwayML.ImageToVideo.prototype, 'create');
const retrieve = vi.spyOn(RunwayML.Tasks.prototype, 'retrieve');

beforeEach(() => {
  vi.stubEnv('RUNWAYML_API_SECRET', 'test');
  vi.stubEnv('STUDIO_PASSWORD', 'pässword');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  createEphemeral.mockReset().mockResolvedValue({ uri: 'runway://photo' });
  create.mockReset().mockResolvedValue({ id: ID } as never);
  retrieve.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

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

const get = (id = ID) =>
  GET(new Request(`http://test/api/videos/${id}`, { headers }), {
    params: Promise.resolve({ id }),
  });

const waitResult = (result: Promise<unknown>) =>
  retrieve.mockReturnValue({ waitForTaskOutput: () => result } as never);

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

test('reports finished, unfinished and failed videos', async () => {
  waitResult(Promise.resolve({ output: ['https://cdn.test/video.mp4'] }));
  expect(await (await get()).json()).toEqual({ status: 'done', url: 'https://cdn.test/video.mp4' });

  waitResult(Promise.reject(new TaskTimedOutError({ id: ID, status: 'RUNNING' } as never)));
  expect(await (await get()).json()).toEqual({ status: 'working' });

  waitResult(Promise.reject(new TaskFailedError({ id: ID, status: 'FAILED', failure: 'x' } as never)));
  expect(await (await get()).json()).toMatchObject({ status: 'failed' });
});

test('rejects an ID that is not a UUID', async () => {
  expect((await get('../organization')).status).toBe(400);
  expect(retrieve).not.toHaveBeenCalled();
});
