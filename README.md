# Matrix Tours & Travel

A Next.js site with a page per tour. On each page, staff can turn a destination photo
and a short prompt into a 5 or 10 second video, made with Runway.

## Run it

Needs Node.js 20.9 or later.

1. `npm install`
2. `cp .env.example .env.local`
3. Create an API key at <https://dev.runway.com> and set it as `RUNWAYML_API_SECRET` in
   `.env.local`. Never commit it or paste it into chat.
4. `npm run dev`, then open <http://localhost:3000>

Every video spends Runway credits. The button shows the estimate before you start: a
5 second draft is 25 credits and a 5 second final is 60.

In production, set `STUDIO_PASSWORD` as well. Video making stays off without it, so that
visitors can't spend your credits.

## Good to know

- The tours in `src/lib/tours.ts` are samples. Replace them with the real ones.
- Runway's video links expire within 24 to 48 hours. Save the videos you want to keep.
  The site doesn't store them or show them to visitors yet.
- Drafts use Runway's Gen-4 Turbo model and finals use Gen-4.5. Models, shapes, lengths and
  credit prices are in `src/lib/video-options.ts`.

## Check it

`npm run typecheck`, `npm test` and `npm run build`. The tests never call Runway.
