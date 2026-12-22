import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { VideoStudio } from '@/components/video-studio';
import { getTour } from '@/lib/tours';
import { listVideos, videoUrl } from '@/lib/video-store';

type Props = { params: Promise<{ slug: string }> };

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: getTour((await params).slug)?.name };
}

export default async function TourPage({ params }: Props) {
  // Render on each visit, so new videos show up without a rebuild.
  await connection();
  const tour = getTour((await params).slug);
  if (!tour) notFound();

  const videos = (await listVideos(tour.slug)).map(({ id, savedAt }) => ({
    id,
    url: videoUrl(tour.slug, id),
    savedOn: dateFormat.format(savedAt),
  }));

  return (
    <>
      <h1>{tour.name}</h1>
      <p className="region">{tour.region}</p>
      <p className="lead">{tour.summary}</p>
      {videos.length > 0 && (
        <section aria-label={`Videos of ${tour.name}`} className="gallery">
          {videos.map(({ id, url }, index) => (
            <video
              key={id}
              src={url}
              aria-label={`${tour.name} video ${index + 1}`}
              controls
              muted
              loop
              playsInline
              preload="metadata"
            />
          ))}
        </section>
      )}
      <VideoStudio
        slug={tour.slug}
        name={tour.name}
        initialPrompt={tour.videoPrompt}
        videos={videos}
      />
    </>
  );
}
