import { Readable } from 'node:stream';
import { getTour } from '@/lib/tours';
import { isVideoId, openVideo } from '@/lib/video-store';

/** Reads a single-range header. Returns undefined to send the whole file, null if invalid. */
function parseRange(header: string | null, size: number) {
  const match = header?.match(/^bytes=(\d*)-(\d*)$/);
  if (!match || (!match[1] && !match[2])) return undefined;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end && start < size ? { start, end } : null;
}

/** Serves a saved video. Safari only plays video from servers that support ranges. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string; id: string }> },
) {
  const { slug, id } = await params;
  const file = getTour(slug) && isVideoId(id) ? await openVideo(slug, id) : null;
  if (!file) return new Response('Not found', { status: 404 });

  const { size } = await file.stat();
  const range = parseRange(request.headers.get('range'), size);
  if (range === null) {
    await file.close();
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }

  const { start, end } = range ?? { start: 0, end: size - 1 };
  const headers: Record<string, string> = {
    'Content-Type': 'video/mp4',
    'Content-Length': String(end - start + 1),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=3600',
  };
  if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;

  // The stream closes the file when it ends or the visitor leaves.
  const stream = file.createReadStream({ start, end });
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    status: range ? 206 : 200,
    headers,
  });
}
