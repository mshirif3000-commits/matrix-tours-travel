export type Tour = {
  slug: string;
  name: string;
  region: string;
  summary: string;
  /** Starting text for the video prompt. Describes motion, since the photo sets the scene. */
  videoPrompt: string;
};

// Sample tours. Replace these with the real catalogue.
export const tours: Tour[] = [
  {
    slug: 'santorini',
    name: 'Santorini',
    region: 'Greece',
    summary: 'Whitewashed villages above the caldera, and long evenings by the sea.',
    videoPrompt:
      'Slow aerial push forward over the village towards the sea. Warm sunset light, gentle waves, light breeze.',
  },
  {
    slug: 'marrakech',
    name: 'Marrakech',
    region: 'Morocco',
    summary: 'Souks, courtyard gardens and a day trip to the Atlas Mountains.',
    videoPrompt:
      'Smooth forward walk through the scene at eye level. Lanterns sway slightly and dust drifts in the golden light.',
  },
  {
    slug: 'kyoto',
    name: 'Kyoto',
    region: 'Japan',
    summary: 'Temples, bamboo groves and tea houses at an unhurried pace.',
    videoPrompt:
      'Slow sideways camera glide. Leaves move in a soft breeze and morning mist drifts through the scene.',
  },
];

export const getTour = (slug: string) => tours.find((tour) => tour.slug === slug);
