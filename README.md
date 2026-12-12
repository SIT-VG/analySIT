# analySIT tracker source

Created by the **Vanguard from the Sports pillar** for SIT clubs. For a club dashboard, [use the blank template](https://github.com/SIT-VG/analySIT) and its setup guide. The [sample site](https://sit-vg.github.io/analySIT-demo/) uses synthetic data only.

## Local development

Use Node.js 22.20 or a current Node.js 24 release and npm. The collector uses Node’s built-in TypeScript support.

```sh
npm ci
npm test
npm run build
npm run demo
```

The demo command writes an ignored sample to `public/dashboard.json` and starts Vite. No token is needed. The sample has a fixed reference time, so its posting interval stays consistent. To preview a collected snapshot, put it in the same ignored location and use `npm run dev`. Only use synthetic data in development screenshots and fixtures.

## How a deployment works

The starter schedules one check each Monday at 00:00 Singapore time. The dashboard warns after eight days without a successful update. Existing copies keep their own schedules. To switch an existing copy, update the `schedule` block in `.github/workflows/instagram.yml` to match the [starter workflow](starter/.github/workflows/instagram.yml) and use the weekly tracker release.

The default `main` branch contains the starter files only. The `tracker` branch contains the React interface, collector, reusable workflow and tests. A copy’s workflow pins one commit of the shared repository. The reusable workflow checks out its own code at that revision. It reads the calling repository’s configuration as data and never executes code from the club repository.

1. The collection job validates the handle. An empty handle exits without publishing. The Apify secret is passed only to the live collection step. The collector sends one capped request and checks the returned username, profile visibility and publication dates.
2. It filters the response, deduplicates posts, updates the 90-day series and saves a single file to the club’s independent `data` branch. The GitHub API refuses a non-fast-forward update. Public Git history persists beyond the chart window.
3. A separate read-only job builds the interface and includes that specific snapshot in the Pages artefact. The deployment job alone can publish Pages. An unsuccessful collection leaves the previous site online.

For previews, the collector writes selected image addresses only to a temporary file outside the checkout. A separate step without the Apify or GitHub token downloads images from Instagram media hosts, rejects redirects and re-encodes the stills as WebP at up to 320 pixels. Only the relative paths enter the snapshot. The workflow passes the resized covers to the Pages job in a one-day artefact. Missing or blocked images leave the original post links usable.

The sample deployment is restricted to `SIT-VG/analySIT-demo`, with `demo: true` and the synthetic handle `example`. It does not need an Apify secret. Never use this option for a club. The sample uses original illustrations from `demo-art` in place of Instagram images and omits external post links.

## Release checklist

1. Work on `tracker`. Run tests and a clean production build. Verify both desktop and phone layouts. Check that no secrets or real club data appear in tracked files.
2. Push `tracker` and confirm that **Test the tracker** passes. Tag the tested commit with a new semantic version such as `v1.0.1` and publish release notes. Do not move an existing release.
3. Use `node scripts/starter.ts v1.0.1 <empty-directory>` to render the starter files from a clean checkout of the tagged commit. It resolves the tag to a full commit hash and replaces the marker in the starter workflow. Review the changes against `main` before committing them. Keep the template handle blank.
4. Update the demonstration copy to the same release. Confirm that its public site loads and that the workflow has written a new data snapshot. Clubs receive version proposals through Dependabot. Changes to the starter files themselves need separate migration instructions for existing copies.

The configuration and data model are shared between versions. If a change breaks compatibility, include a tested migration and rollback instructions before release.
