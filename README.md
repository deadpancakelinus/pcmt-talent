# PCMT Talent

Site for PCMT casters and prod. Lives at https://pcmt-talent.pages.dev

Pages:
- Stats - highlight stats at the top (edit highlights.js to change them), then stat records, NA and EMEA kept seperate, all time or one season: most kills / ACS / KAST / deaths / assists / first kills / K/D / ADR in a Bo3 and in a Bo5, single map records, and best season averages. pick a game to also see the team cards, notes and player matchup
- Notes - every note anyone has sent, searchable, filter by game or Fact/Story
- VODs - every game with a vod link, youtube clips and notes
- Database - players / series / maps for the season, plus leaders, standings and records
- Teams - the media sheets. hit Edit on a team to change it on the site (teams-data.js is just the starting copy)
- Log - every note, fact, vod link and clip change (who, what, where, when). the database writes it so it can't be skipped
- People - admins and the manager. the two links to send out and everyone's role

The New note button opens the notes window. Notes are all stored on the Notes page and show on that game's VODs entry too.

## Where the stats come from

It loads data.js, players.js, season-teams.js, trumps-cards.js, rosters.js, series-stats.js, rankings.js and losersq-data.js from fantasy.pcmt.gg, so it's always whatever the fantasy site's hourly PCMT.gg sync grabbed. It checks again every 5 min.

## Setting it up

1. Run setup/talent-setup.sql in supabase (same project as the fantasy site)
2. Supabase > Authentication > URL Configuration > add `https://pcmt-talent.pages.dev/**` to Redirect URLs
3. Cloudflare > Workers & Pages > create a Pages project called `pcmt-talent` from this repo (no build settings)
4. shovels03 logs in first and becomes the Manager automatically
5. Send links from the People page. the talent link gives the Talent role, the viewer link is just the site

## Roles

- Manager (shovels03) - everything, can give and take every role
- Admin - can edit anything (sheets, highlights, vods, clips, anyones notes) and give or take Talent
- Talent - can add notes and edit/delete their own
- Viewer - anyone logged in without a role, can look but not change anything

Make a new talent link on the People page if the old one gets passed around, the old one stops working.

If the site is opened anywhere other than pcmt-talent.pages.dev it runs as a test copy (no login, notes only save in your browser).

## App

It can be installed as an app (manifest.webmanifest + sw.js). Chrome/Edge show an Install app button, on iPhone it's Share > Add to Home Screen.

## Updating

Push the changes and change the number in version.json. Anyone with it open gets an "Update now" bar.
