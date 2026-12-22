import Link from 'next/link';
import { tours } from '@/lib/tours';

export default function Home() {
  return (
    <>
      <h1>Tours</h1>
      <p className="lead">Pick a tour to make a short video for it from one of your photos.</p>
      <ul className="tour-list">
        {tours.map((tour) => (
          <li key={tour.slug}>
            <Link href={`/tours/${tour.slug}`}>
              <h2>{tour.name}</h2>
              <p className="region">{tour.region}</p>
              <p>{tour.summary}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
