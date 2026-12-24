# Pixels

Draw 16 by 16 pixel art and browse everyone else's, at **https://pixels.jkwoo.dev**.

![Pixels](public/pixels.png "Pixels")

Jordan made it in 2019 as a Node and Express app that kept drawings in memory. It now runs on Cloudflare's free plan: a Worker (`src/`) makes the pages, a D1 database keeps the drawings, and `public/` holds the styles and browser code. The Express version is in the history, up to commit `36f94b5`.

## Posting

- A new drawing shows up right away for the person who made it, and for everyone else once it's approved at `/review`. Cloudflare Access decides who can open that page.
- Drawings must be exactly 16 by 16 and use the seven colors. Names are up to 40 characters.
- Each visitor can post 5 drawings a minute and 10 a day. When 300 are waiting, posting pauses.
- No personal information is stored. The daily count uses a one-way hash of the visitor's address with a random salt, and both are deleted every day. A random cookie lets people see their own waiting drawings.
- Declined and removed drawings are deleted after 30 days.

## Working on it

Needs Node 24.

```
npm install
npm run dev    # http://localhost:8787, with a local copy of the database
npm test
```

Every push to `master` deploys. After adding a file to `migrations/`, run `npx wrangler d1 migrations apply pixels --remote` before pushing.

## API

- `GET /api/all`: the latest 500 approved drawings
- `GET /api/id/:id`: one approved drawing
- `POST /api/submit`: JSON with `pixels` (256 digits, row by row: 0 black, 1 red, 2 orange, 3 yellow, 4 green, 5 blue, 6 purple, 9 white), `name` and `author`
