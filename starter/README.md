# analySIT

Check when your club last posted on Instagram, compare engagement across recent posts and follow posting frequency and follower growth. Select a thumbnail or **View on Instagram** to open the original post in a new tab. Each club has its own public GitHub Pages site.

Created by the **Vanguard from the Sports pillar**. This template has no affiliation with any individual club.

[View the sample dashboard](https://sit-vg.github.io/analySIT-demo/) · [Create a club repository](https://github.com/SIT-VG/analySIT/generate) · [Tracker source](https://github.com/SIT-VG/analySIT/tree/tracker)

## Before you start

Use one public Instagram account per repository. You need permission to collect and publish its data, a GitHub account with repository administrator access and a club-managed Apify account. You do not need the club’s Instagram password.

[Meta requires permission for automated collection](https://about.fb.com/news/2021/04/how-we-combat-scraping/). This tracker uses [Apify’s Instagram Profile Scraper](https://apify.com/apify/instagram-profile-scraper), an independent service. Its authorisation from Meta has not been verified. Confirm the applicable permissions before enabling collection.

**This site is public.** The workflow publishes the handle, follower and post counts, recent caption excerpts, post links, dates, types and engagement counts. It keeps days and post dates for up to 90 days in the current snapshot. Older versions, including removed captions, remain accessible in the Git history of the public `data` branch. Apify also processes and stores the original results under its own account settings. Keep private records out of this repository.

The dashboard also publishes small square previews of recent public posts. Make sure your club can republish these images. The workflow strips image metadata and publishes only resized covers. It keeps the original image addresses and image files out of the Git history. GitHub retains the temporary thumbnail artefact for one day. Copies on the site remain visible until the next successful deployment replaces them or you unpublish the site.

## Publish your dashboard

1. On [SIT-VG/analySIT](https://github.com/SIT-VG/analySIT), select **Use this template → Create a new repository**. Choose the club’s owner and repository name. Choose **Public** for free GitHub Pages hosting. Leave **Include all branches** off.
2. In the new repository, open **Settings → Pages**. Under **Build and deployment**, set **Source** to **GitHub Actions**. Enable Actions if prompted and allow the reusable workflow from `SIT-VG/analySIT`.
3. Create a token in [Apify’s integrations settings](https://console.apify.com/settings/integrations). In GitHub, open **Settings → Secrets and variables → Actions → New repository secret**. Set the name to `APIFY_TOKEN` and paste the token as the secret value. Never put it in a configuration file, issue or commit.
4. Edit [config.json](config.json) on the default branch. Replace the empty `instagramHandle` with your club’s handle, without the profile URL. Leave `timezone` as `Asia/Singapore`. Commit the change.

Open **Actions → Update Instagram dashboard**. When the deployment succeeds, open the URL in the deployment job or **Settings → Pages**. Share that link with the XCO. No website sign-in is required. A blank handle skips collection and deployment.

## Read the figures

| Figure | What it measures |
| --- | --- |
| Time since last post | Time since the newest available publication date. An older pinned post cannot take its place. |
| Followers | The current public count and change since the first check, when both counts are available. |
| Total posts | The current count reported on the profile. |
| Average likes and comments | A separate average for each metric across up to 12 recent posts. Each average includes public zeros and excludes hidden counts. |
| Posting frequency | Unique posts observed with publication dates from the start of tracking. Weeks begin on Monday in Singapore. The first and last weeks may be partial. |
| Follower growth | The last available follower count each Singapore day. Missing readings leave gaps. |
| Engagement by post | The latest available likes and comments for each post, ordered by its publication date. These are cumulative counts. |

The **7, 30 and 90 day** controls apply to the activity trends. Use the table button beside each chart to read the values. Sort the recent posts by date, likes or comments. All dates and times use Singapore time.

The first collection shows available recent posts immediately. It cannot reconstruct earlier follower counts. The service samples up to 12 profile posts at a time, so it can miss posts between checks, releases outside the grid and posts removed before a check. A carousel counts once. Stories, private posts, individual comments and follower lists are excluded.

Carousels show the cover or first image. Videos and Reels use a still image. If an image is missing, the post type icon and Instagram link remain available. The sample dashboard uses illustrations and fictional posts, so it has no external post links.

## Updates and operating costs

The workflow runs at 17 minutes past each hour, on changes to the configuration or workflow, and on manual request. GitHub [can delay or skip a scheduled run](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule). The refresh button reloads the latest published figures without starting a paid request.

Each live check requests one profile with paid About details disabled. At the [December 2026 free-plan rate](https://apify.com/apify/instagram-profile-scraper/pricing) of US$2.60 per 1,000 profiles, 744 hourly checks use about US$1.93 of the [US$5 monthly credit](https://apify.com/pricing). Rates can change. Manual checks and other jobs use the same account allowance. The per-run cap of US$0.01 is not a monthly spending limit.

The club workflow uses a fixed release of the shared tracker. Dependabot checks weekly for updates. Review the proposed release and workflow reference before merging. Approved changes deploy automatically. Revert the update commit to return to an earlier compatible version. Only trusted maintainers should be able to edit workflows that use the token.

## If something goes wrong

- **No site yet.** Check the Actions log, handle, public account visibility, Pages source, secret name and available Apify credit. Reserve the `data` branch for the tracker. Check whether organisation rules allow the workflow to write that branch and deploy Pages.
- **Update failed.** The previous site stays available. A warning appears after three hours without a successful check. Fix the cause and choose **Actions → Update Instagram dashboard → Run workflow** on the default branch. Check Apify before retrying a timeout, as the first run may still be billable.
- **Scheduled checks stopped.** GitHub can disable schedules after 60 days of repository inactivity. Choose **Enable workflow** on the workflow page, then start a manual run.
- **Changing or removing a handle.** A different handle starts fresh trends on its first successful check. A blank handle or a private account leaves the last site online. To stop publication, disable the workflow, [unpublish GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/unpublishing-a-github-pages-site) and revoke the token. Unpublishing does not erase the public repository or its history.

## Future work

Annual work plans and event calendars, interest checks, proposals, expected turnout, post-event reports, attendance sheets, claims, media uploads and attendance analysis are planned separately. Internal records will need controlled access and private storage.
