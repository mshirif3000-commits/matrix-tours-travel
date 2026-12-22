import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { VideoStudio } from '@/components/video-studio';
import { getTour, tours } from '@/lib/tours';

type Props = { params: Promise<{ slug: string }> };

export const generateStaticParams = () => tours.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: getTour((await params).slug)?.name };
}

export default async function TourPage({ params }: Props) {
  const tour = getTour((await params).slug);
  if (!tour) notFound();

  return (
    <>
      <h1>{tour.name}</h1>
      <p className="region">{tour.region}</p>
      <p className="lead">{tour.summary}</p>
      <VideoStudio slug={tour.slug} name={tour.name} initialPrompt={tour.videoPrompt} />
    </>
  );
}
