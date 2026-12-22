import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, open, readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebStream } from 'node:stream/web';
import { getTour } from './tours';

// Keeps finished videos on disk as <VIDEO_DIR>/<tour>/<task ID>.mp4. To move to cloud
// storage, replace the functions in this file.

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export const isVideoId = (id: string) => UUID.test(id);
export const videoUrl = (slug: string, id: string) => `/media/${slug}/${id}`;

const root = () => path.resolve(/* turbopackIgnore: true */ process.env.VIDEO_DIR || 'data/videos');

/** Both parts are checked here because they come from URLs and become a file path. */
function filePath(slug: string, id: string) {
  if (!getTour(slug) || !isVideoId(id)) throw new Error('Unknown tour or video ID');
  return path.join(root(), slug, `${id}.mp4`);
}

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';

/** Lists a tour's videos, newest first. */
export async function listVideos(slug: string) {
  const folder = path.join(root(), slug);
  const names = await readdir(folder).catch((error) => {
    if (isMissing(error)) return [];
    throw error;
  });
  const videos = await Promise.all(
    names
      .filter((name) => name.endsWith('.mp4') && isVideoId(name.slice(0, -4)))
      .map(async (name) => {
        const info = await stat(path.join(folder, name)).catch(() => null);
        return info && { id: name.slice(0, -4), savedAt: info.mtime };
      }),
  );
  return videos
    .filter((video) => video !== null)
    .sort((a, b) => b.savedAt.getTime() - a.savedAt.getTime());
}

export async function hasVideo(slug: string, id: string) {
  return stat(filePath(slug, id)).then(
    () => true,
    (error) => {
      if (isMissing(error)) return false;
      throw error;
    },
  );
}

/** Copies a finished video from Runway. It only appears once the whole file has arrived. */
export async function saveVideo(slug: string, id: string, sourceUrl: string) {
  const target = filePath(slug, id);
  const partial = `${target}.${randomUUID()}.part`;
  await mkdir(path.dirname(target), { recursive: true });
  try {
    const response = await fetch(sourceUrl, { cache: 'no-store' });
    if (!response.ok || !response.body) throw new Error(`Download failed: ${response.status}`);
    await pipeline(Readable.fromWeb(response.body as WebStream), createWriteStream(partial));
    await rename(partial, target);
  } catch (error) {
    await rm(partial, { force: true });
    throw error;
  }
}

/** Opens a saved video, or returns null if there isn't one. The caller must close it. */
export async function openVideo(slug: string, id: string) {
  return open(filePath(slug, id)).catch((error) => {
    if (isMissing(error)) return null;
    throw error;
  });
}

export const removeVideo = (slug: string, id: string) => rm(filePath(slug, id), { force: true });
