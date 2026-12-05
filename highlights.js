// highlight stats for the top of the Stats page. NA and EMEA each have their own list
// just edit the text here to change them. each section has a name and a list of lines
// (edits made on the site get saved to the database and win over this file)

var PCMT_HIGHLIGHTS_NOTE = "source: pcmt.gg, through Nov 29, 2026; showmatches excluded"
var PCMT_HIGHLIGHTS_EMEA_NOTE = "source: pcmt.gg, through Dec 2, 2026. S2 = every S2 series, map by map only for playoffs. S1 = season averages"

// NA (a few lines count both regions, those say so)

var PCMT_HIGHLIGHTS = [
  {
    name: "Player Streaks & Records",
    items: [
      "platy is 1–7 in BO3s. Only BO3 win: NBR 2–1 PRX (S4). 0–5 with RRQ, who won both BO3s he sat out",
      "Epsilon and amiable are also 1–7 in BO3s",
      "xixi has never won a series (0–5, all with cow paulo FaN Club, S3)",
      "sinderinho is 6–1 in series, best record among players with 5+ series",
      "shadow lost 9 series in a row (Nov 2025 to Jun 2026), also 17 maps in a row. Career 3–14",
      "art won 7 series in a row (May 25 to Aug 4, 2026). makya, sinderinho, caleb, guilty crown and kaydeg each won 6",
      "Sting won 13 maps in a row; MrCrocMan is next with 11"
    ]
  },
  {
    name: "Journeymen",
    items: [
      "Night has played for 14 teams across 5 events in NA and EMEA. Also most series (39), maps (95), deaths (1,582) and assists (604)",
      "caesparz has played for 11 teams, and now has a team named after him (Freaks Need Caesparz, S4)",
      "Only 3 players have played in both regions: Night, snowfall and linus"
    ]
  },
  {
    name: "Duos & Rivals",
    items: [
      "claps and caesparz have played 22 series together (15–7). dunkn and thighs also have 22 (13–9)",
      "claps vs amara is the most-played player matchup: 8 series, dead even at 4–4",
      "kaydeg is 5–1 against caesparz. Sting is 5–1 vs jaypee, angus 5–1 vs amara"
    ]
  },
  {
    name: "Career & Season",
    items: [
      "claps has the most career kills (1,796), most 30-kill maps (17), series MVPs (21), first kills (267) and best rating (1.45)",
      "claps has 17 maps with 30+ kills; izz is next with 11, haych and MrCrocMan have 8",
      "Biggest season carry: claps for Kurt's Kittens (S1 NA), 1.58 rating vs 0.92 for his teammates. claps holds the top 3 carry seasons (KAT, WING, C9)",
      "claps had 31% of Clown9's kills in S3, the highest share of a team's kills in a season. james (FNC), avi (TS) and MrCrocMan (T1) each had 30%",
      "Best debut: colt, 445 ACS and 27 kills on his first map (Ascent 13–4 vs IHOP, S3)"
    ]
  },
  {
    name: "Single-Map Records",
    items: [
      "Most kills on a map: straight, 48 (Abyss 19–17 OT vs ZIRC, S2)",
      "Most kills in a regulation map: colt, 38 (38/12/0 on Jett, Breeze 13–10 vs FNC, S3)",
      "Highest ACS: MrCrocMan, 606 (Ascent 13–0 vs FNC, S3). Also the highest ADR (381) and rating (2.52)",
      "Best +/-: Sting, +28 (34/6, Summit 13–6 vs C9, S3)",
      "Fewest kills: 0. jolly went 0/15/3 (Lotus 5–13 vs SPG, S3 NA)",
      "claps had 11 first kills and 0 first deaths on one map (Lotus vs YD, S1)",
      "Highest HS% in a regulation map (15+ kills): cooleo, 66% (Sunset 13–10 vs NRG, S4)",
      "Fewest deaths on a full map: 6. Moelandblue (19/6) and longclaw (12/6), both on Sunset in KAT vs YD (S1)",
      "Most first deaths in a regulation map: 10. basil (WALL, Bind), art (KRU, Bind), Tonnoman (HOT, Ascent)",
      "straight got 47% of his team's kills on one map: 32 of Team Slugshow's 68 on Lotus (9–13 loss vs TL, S3)"
    ]
  },
  {
    name: "Series Records",
    items: [
      "Most kills in a BO3: straight, 96 (DRG 2–1 ZIRC, S2)",
      "Most kills in a BO5: claps, 126 (KAT 3–2 WALL, S1)",
      "MrCrocMan dropped 101 kills in a 3–0 BO5 (T1 3–0 NAVI, S3 playoffs)",
      "Longest BO3: DRG 2–1 ZIRC, 85 rounds"
    ]
  },
  {
    name: "Losing Efforts",
    items: [
      "Most kills in a lost map: cooleo, 45 (Split 17–19 OT vs FSG, S3)",
      "Most kills in a lost regulation map: claps, 36 (Haven 11–13 vs YD, S1)",
      "Most kills in a lost series: claps, 119 (KAT 1–3 YD, BO5). In a BO3: haych, 94 (WING 2–1 TS)"
    ]
  },
  {
    name: "Team Records",
    items: [
      "Tequila Sunrise went 1–8. Also 0–4 in deciding map 3s and 1–8 on their own map picks (S2)",
      "Knives R' Us lost 7 series in a row, the longest team losing streak. Finished 1–7, and went 0–5 on Split (S2)",
      "cow paulo FaN Club lost 6 series in a row",
      "Longest team win streak: 6 series. Tech Pause Esports, Clown9, Team 1, Xually Terribly Cursed",
      "Team 1 won 11 maps in a row; XTC and JDG won 9",
      "Tequila Sunrise lost 8 maps in a row, the longest team map losing streak",
      "Clown9 are 6–1 in deciding map 3s (S3)",
      "Tech Pause Esports won 11 of 15 maps decided by 2 rounds, and went 7–0 on Abyss (S2)",
      "The Wooden Fence are 1–8 in maps decided by 2 rounds (S2)",
      "Team Entropy are 0–5 on Ascent, tied with Knives R' Us (0–5 on Split) for the worst record on one map",
      "IHOP won Lotus 13–0 and still lost the series (IHOP 1–2 FSG, S3)",
      "Teams lose their own map picks more than they win them (184–199)",
      "Spank Ptheory Gaming win 71% of pistol rounds (37–15); 100 Tony's win only 32% (S3)"
    ]
  },
  {
    name: "Comebacks",
    items: [
      "cow paulo FaN Club came back from 1–10 on Ascent, winning 12 of the last 13 rounds for 13–11 vs SSG (S3)",
      "ZIRC came back from 4–12 to win Sunset 14–12 vs DRG, who were one round away (S2)",
      "Sunshine and Rainbows came back from 4–11 in a map 3, saving 4 map points to win Lotus 15–13 and the series vs Dementia Found Me (S3)",
      "Team 1 came back from 1–8 on Haven to win 14–12 in OT vs Clown9 (C9 still won the series 2–1, S3)",
      "The team that lost map 1 came back to win 37 series",
      "No team has come back from 0–2 down in a series"
    ]
  },
  {
    name: "Collapses",
    items: [
      "DeRank Gamers had 8 map points and lost (led ZIRC 12–4 on Sunset, lost 12–14, S2)",
      "Squirtle Squad Gaming led 10–1 and lost Ascent 11–13 vs cow paulo FaN Club (SSG still won the series, S3)",
      "CRazy Zigzagoon had 6 map points and lost Corrode 14–16 vs Everybody Dance Meow (S4)"
    ]
  },
  {
    name: "Round Trends",
    items: [
      "The team leading at half wins the map 81% of the time (328–78)",
      "Teams that won both pistol rounds still lost the map 70 times (176–70)",
      "Team 1 are the bomb squad: most defuses (62) and most detonations (23)",
      "Only 77 rounds have ended on the timer; XTC and Team 1 won 7 each that way"
    ]
  },
  {
    name: "Maps",
    items: [
      "4 maps have ended 13–0: T1 vs FNC (Ascent), KAT vs WALL (Ascent), IHOP vs FSG (Lotus), HOT vs LARP (Abyss)",
      "Longest maps: 19–17 (36 rounds), Abyss DRG vs ZIRC (S2) and Split FSG vs RRQ (S3)",
      "Haven is the most played map (72). Split is the most banned (107), Lotus the most picked (61)"
    ]
  },
  {
    name: "Agents",
    items: [
      "Omen is the most played agent. Gekko is 0–5; Harbor wins 63% (43 maps)",
      "otaka played Neon on 34 of 36 maps. Pi played Fade on 31 of 32; claps played Clove on 30",
      "MrCrocMan's Phoenix: most played and best, 21 maps at a 1.49 rating, plus the record 606 ACS map",
      "claps's Clove: most played and best, 30 maps at a 1.47 rating",
      "Best by agent (min 5 maps): Yoru shipty (1.52), Raze Angus (1.47), Jett lucas (1.44), Sova Sting (1.34)"
    ]
  }
]

// EMEA
var PCMT_HIGHLIGHTS_EMEA = [
  {
    name: "Player Streaks & Records",
    items: [
      "sinderinho and Yessi are 6–1 in S2 series and have won 6 in a row, both with XTC. alex and ZiDin (also XTC) are 5–1",
      "Night, shipty and otaka each lost 5 series in a row in S2",
      "Night is 3–5 in S2 series, playing for 3 different teams (ATLC, SOG, NATS)",
      "shipty has the 3 biggest kill series in EMEA and lost 2 of them: 82 (W vs SOG), 81 (L vs FaZe), 80 (L vs XTC)"
    ]
  },
  {
    name: "Journeymen",
    items: [
      "20 players have played for more than one team in S2 alone",
      "Night, nana, Kramvi, taylorgzz, Ellie and Kaiser each played for 3 teams in S2",
      "Only 3 players have played in both regions: Night, snowfall and linus (counts both regions)"
    ]
  },
  {
    name: "Champions",
    items: [
      "Wetherspoons FC won S1 and never lost a series: 4–0, maps 9–1",
      "The whole WFC title team split up for S2: mide (LARP), King (NOOT), Tonnoman (HOT), faye and Charlotte (SOG)"
    ]
  },
  {
    name: "Series Records (S2)",
    items: [
      "Most kills in a BO3: shipty, 82 (HOT 2–1 SOG, playoffs). Also the best +/- in a series: +41 (82/41)",
      "Most kills in a 2–0: Kai, 65 (NIP 2–0 NATS, playoffs). 32.5 a map and 38% of NIP's kills, the biggest share of a team's kills in an EMEA series",
      "Highest series ACS: autumn, 370 (SOG 2–0 NATS). shipty has the next two: 363 vs LARP and 360 vs ATLC (playoffs)",
      "Most deaths in a series: Tonnoman, 60 (HOT 1–2 XTC)",
      "Most assists in a series: 36. nana and Eva did it in the same series (FaZe 1–2 SEAL, playoffs), Ghrf6 matched it vs NATS",
      "Worst series +/-: Charlotte, -33 (20/53, SOG 1–2 HOT, playoffs)",
      "Lowest series ACS: Charlotte, 65 (8/29, SOG 0–2 XTC, playoffs)"
    ]
  },
  {
    name: "Losing Efforts",
    items: [
      "Most kills in a lost series: shipty, 81 (HOT 1–2 FaZe). heef has 75 (FaZe 1–2 SEAL), Night 72 (ATLC 1–2 NIP)"
    ]
  },
  {
    name: "Season Leaders (S2)",
    items: [
      "shipty leads S2 in kills (459, 24.2 a map), ACS (302) and rating (1.39). Kai is next (289 ACS, 1.37), then heef (277, 1.31)",
      "Best KAST: nana, 81%. Best HS%: alet, 38%. Fewest deaths: Riyako, 12.6 a map",
      "Spolen has played the most maps (24) and has the most deaths (388). otaka is next with 23 maps and 377 deaths",
      "Most assists: Tonnoman 175, Eva 174, nana 173"
    ]
  },
  {
    name: "Season 1",
    items: [
      "mide had the best S1 season: 1.31 rating, 80% KAST and the fewest deaths (11.9 a map) for champions WFC",
      "night had the top ACS in S1 (273) for Team FourK",
      "Pengu averaged 10.5 assists a map in S1, and holds the single-map assist record: 28 (Split vs Team FourK, on Miks)",
      "Kaiser went 0/15/3 on Lotus (2–13 vs SEAL, S2), tying the fewest kills on a full map"
    ]
  },
  {
    name: "Team Records (S2)",
    items: [
      "XTC are 6–1 with 6 straight wins, maps 13–3 and 5 sweeps. Nobody has swept them",
      "XTC's only loss was 1–2 to NIP in groups. They swept NIP 2–0 in the playoffs",
      "HOT and SEAL both started 0–4, then won 3 in a row",
      "ATLC started 2–0 and then lost 4 straight. SOG won their first 3, then lost 3",
      "Deciding map 3s: NATS 3–1, NIP 2–0, SEAL 3–3, NOOT 0–2",
      "14 of 31 S2 series went to a map 3",
      "Every playoff rematch flipped the group result: HOT/ATLC, NATS/SEAL, NOOT/SEAL and XTC/NIP"
    ]
  },
  {
    name: "Playoff Maps (S2)",
    items: [
      "Most kills on a playoff map: shipty, 37 (Haven 16–14 OT vs SOG)",
      "Kai dropped 32 on Split vs NATS and had 14 first kills in the series",
      "XTC beat SOG 13–1 on Sunset. Charlotte had 4 kills on both maps",
      "SEAL beat NOOT 13–2 on Abyss in the deciding map 3",
      "HOT beat SOG 13–3 on Ascent in the map 3 decider"
    ]
  }
]
