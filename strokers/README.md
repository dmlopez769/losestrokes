# Getting Started with Create React App

This project was bootstrapped with [Create React App](https://github.com/facebook/create-react-app).

## Global leaderboard (Supabase)

Ranked scores go to a shared, live leaderboard hosted on [Supabase](https://supabase.com). Without it the game still works, with a leaderboard kept in each browser.

1. Create a free project at [supabase.com](https://supabase.com).
2. In the dashboard open **SQL Editor**, paste in [`supabase/schema.sql`](supabase/schema.sql) and run it. It creates the `scores` table and its rules (3 letters A–Z, a maximum possible score, a blocklist of initials, read-only for players), the private `runs` table, and turns on live updates.
3. Deploy the two Edge Functions (needs the [Supabase CLI](https://supabase.com/docs/guides/cli)):

   ```bash
   supabase login
   supabase link --project-ref <your-project-ref>
   supabase functions deploy start-run --no-verify-jwt
   supabase functions deploy submit-score --no-verify-jwt
   ```

4. Copy `.env.example` to `.env.local` and fill in your project URL and anon (publishable) key from **Project Settings → API**.
5. Restart `npm start`. The leaderboard shows **World rankings · live** when it's connected.

When you deploy, set the same two `REACT_APP_SUPABASE_*` variables in your host's settings: Create React App reads them at build time.

To remove a score, delete its row in the dashboard's **Table Editor**.

### How scores are verified

Players can read the leaderboard but can't write to it. Every ranked score goes through two [Edge Functions](supabase/functions):

- **`start-run`** deals the run: it picks the 10 songs and the four options for each, stores the right answers in the private `runs` table, and limits how often one IP can start runs.
- **`submit-score`** takes the run id, the initials and the log of answers (which song was picked, and how many ms it took). It accepts each run once, replays the log against the stored answers with the same scoring rules as the game ([`_shared/rules.ts`](supabase/functions/_shared/rules.ts)), checks that the claimed times fit the real time the run took, and saves the score it worked out. The browser never sends a score.

If the functions can't be reached, ranked runs are played offline and saved on that device only. The scoring rules live in both `src/utils/scoring.ts` and `supabase/functions/_shared/rules.ts`: change them together. Run the rules' tests with `deno test supabase/functions/_shared`.

## Available Scripts

In the project directory, you can run:

### `npm start`

Runs the app in the development mode.\
Open [http://localhost:3000](http://localhost:3000) to view it in the browser.

The page will reload if you make edits.\
You will also see any lint errors in the console.

### `npm test`

Launches the test runner in the interactive watch mode.\
See the section about [running tests](https://facebook.github.io/create-react-app/docs/running-tests) for more information.

### `npm run build`

Builds the app for production to the `build` folder.\
It correctly bundles React in production mode and optimizes the build for the best performance.

The build is minified and the filenames include the hashes.\
Your app is ready to be deployed!

See the section about [deployment](https://facebook.github.io/create-react-app/docs/deployment) for more information.

### `npm run eject`

**Note: this is a one-way operation. Once you `eject`, you can’t go back!**

If you aren’t satisfied with the build tool and configuration choices, you can `eject` at any time. This command will remove the single build dependency from your project.

Instead, it will copy all the configuration files and the transitive dependencies (webpack, Babel, ESLint, etc) right into your project so you have full control over them. All of the commands except `eject` will still work, but they will point to the copied scripts so you can tweak them. At this point you’re on your own.

You don’t have to ever use `eject`. The curated feature set is suitable for small and middle deployments, and you shouldn’t feel obligated to use this feature. However we understand that this tool wouldn’t be useful if you couldn’t customize it when you are ready for it.

## Learn More

You can learn more in the [Create React App documentation](https://facebook.github.io/create-react-app/docs/getting-started).

To learn React, check out the [React documentation](https://reactjs.org/).
