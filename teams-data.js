// PCMT Media Sheets: each team's media info sheet (players, pronunciation, roles, fun facts).
// Edit here to update the Teams page. code = the team's code on PCMT.gg / fantasy.pcmt.gg, so the page can add its season record.
// player: [name, pronunciation, spectraName, pronouns, role, isIGL, [fun facts], isSub]
var PCMT_MEDIA_TEAMS = [
  { region: "NA", code: "TANK", name: "TANKERS", tag: "", color: "#c9daf8", coach: "Dragon826K", fav: "zikz/mini",
    fact: "Kaydeg and Linus have place 3rd back to back in PCMT",
    players: [
      ["angus", "an-guhs", "Angus", "he/him", "Flex", true, ["i have $15 in fortnite earnings"]],
      ["ahsum", "", "", "", "Sentinel", true, []],
      ["kaydeg", "", "", "", "Duelist", true, []],
      ["linus", "linus", "linus", "they/them", "Controller", true, ["im deaf and blind and have tremours in my hands and most of my brain doesnt work. I'm deeply in love with Kaydeg"]],
      ["androobee", "an-droo-bee", "androobee", "he/him", "Flex", true, []]
    ]},
  { region: "NA", code: "WBG", name: "We Been Gaming", tag: "", color: "#a4c2f4", coach: "", fav: "", fact: "",
    players: [
      ["lucas", "lu-cas", "voodood", "he/him", "Flex", false, ["i won 2 minecraft bedwars tournaments that were casted by gamerboy80"]],
      ["Pavel", "ˈpɑːvɛl", "Pavel", "he/him", "Flex", false, ["I have montages for Val, OW, CSGO and RL :)"]],
      ["Tery", "teh-ree", "Tery_", "he/him", "Controller", false, ["I used to compete, cast, and write for TF2 esports."]],
      ["Caleb", "K-leb", "GrimIsNotGrim", "", "Flex", true, []],
      ["Igneous", "Ig-knee-us", "Igneous", "Any", "Initiator", false, ["Dairy Queen spicy tenders changed me personally"]]
    ]},
  { region: "NA", code: "FNC", name: "Freaks Need Caesparz", tag: "", color: "#cfe2f3", coach: "niboos", fav: "",
    fact: "we love caesparz. claps, psyclone, and racical all played with caesparz",
    players: [
      ["claps", "claps", "LE SSERAPHINEE (la sera fein)", "im him", "Controller", false, ["I used to be good at val and overwatch now washed, Ive meet psyclones old teammate irl, 4th pcmt season"]],
      ["Psyclone", "cyclone", "", "he/him", "Sentinel", true, ["i'm claps's golden boy, also i can't hear directionally but idgaf"]],
      ["radical", "RAH dih cull", "", "he/him", "Duelist", false, ["I have a Jett and a Raze tattoo. I'm the team unc at 36."]],
      ["Nam3less", "Name less", "", "he/him", "Initiator", false, []],
      ["Sylos", "sai los", "", "he/him", "Duelist", false, []]
    ]},
  { region: "NA", code: "LOUD", name: "Leading Ourselves Under Delusion", tag: "LOUD", color: "#c9daf8", coach: "Lil Thighs", fav: "", fact: "",
    players: [
      ["Avi", "Ah-vee", "Sleepybear", "he/him/his", "Duelist", false, []],
      ["SizeableYeet", "Syes-a-ble", "SizeableYeet", "he/him/his", "Sentinel", true, ["Once took a semester of Spanish class alongside Kylie Kardashian."]],
      ["DinoNuggies / Dino", "Die-know (like dinosaur)", "DinoNuggies", "he/him/his", "Controller", false, []],
      ["RoRo", "Row-Row", "RoRo", "", "Initiator", false, []],
      ["Tenyaku", "10-yah-coo", "Tenyaku", "Any", "Duelist", false, ["We are winning this season, also ive never played against claps"]]
    ]},
  { region: "NA", code: "SRG", name: "Shaymin's Really Good", tag: "SRG", color: "#c9daf8", coach: "", fav: "", fact: "",
    players: [
      ["Colt", "cole-t", "", "he/him", "Duelist", false, ["I hecking love Billie Eilish"]],
      ["Pieta", "Pi-ye-tuh", "", "she/her", "Duelist", false, ["I love Aria from Zenless Zone Zero"]],
      ["Pumpkin", "pump-kin", "", "he/him", "Controller", true, []],
      ["Platinum", "plat-eh-num", "Plxtinum", "he/him", "Flex", true, []],
      ["Paul", "", "", "he/him", "Duelist", false, []],
      ["syaipanda", "sai-panda", "syaipanda", "she/her", "", false, ["I have 5 siblings and all of us have been the highest rank in at least 1 game"], true]
    ]},
  { region: "NA", code: "NBR", name: "Namebrand Ramyeon", tag: "NBR", color: "#c9daf8", coach: "", fav: "Chobra",
    fact: "This team features a OG season one duo of Lore and Platy from Absolute Cinema. Art Makya double duelist on crack",
    players: [
      ["josh67", "josh-six-seven", "josh67", "he/they", "Flex", true, ["washed t3 player, first season of PCMT, traveled to 2 lans and got grouped twice."]],
      ["Lore", "Lore", "Lore", "any pronouns", "Controller", false, ["I've been in this since day one and only made playoffs once (we went 0-2 😭)"]],
      ["Platypus Eggs", "Platy", "Platypus Eggs", "he/him", "Sentinel", false, ["As of the start of the season, has yet to win a Bo3 in PCMT. | Top 5 player in S1 |"]],
      ["Makya", "Muh-Kai-Yuh", "Makya", "any pronouns", "Duelist", false, ["I PLAYED WITH CAESPARZ :)"]],
      ["Art", "Art", "Art", "", "Duelist", false, ["When things get hard, I get harder."]]
    ]},
  { region: "NA", code: "PRX", name: "Perfect RetaXe", tag: "PRX", color: "#c9daf8", coach: "JW", fav: "Bren",
    fact: "Max and Henry known eachother for 20 Years, and nick and quinn very long as well.",
    players: [
      ["Croc", "OBV", "Croc", "he/him/his", "Flex", true, ["#2 in stats season best player LEL, was on a team with reduxx's fort duo"]],
      ["Toast", "OBV", "ToastEmUp", "he/him/his", "Controller", false, ["Studying Computer Engineering. Wizard main in DnD. Been to 2 total solar eclipses in his life. Pet Peeve: People who dont accele…"]],
      ["Tawngay", "OBV", "Tawngay", "he/him/his", "Flex", false, ["Boring asf geometry teacher"]],
      ["Hanky", "OBV", "HankyJanky", "he/him/his", "Initiator", false, ["Know more about Zigzagoons then Tenya and out lawyered SizeableYeet, doctoral student, likes volleyball"]],
      ["aproxi", "aproxi", "aproxi", "he/him/his", "Duelist", false, ["masters widow onetrick in ow. I'm a design and HCI senior at carnegie mellon. Fun fact I worked on the branding teams for champs 2026 and LOL worlds 2026. National Ultimate Frisbee team (colorado)"]],
      ["JW NINJA", "", "", "", "", false, ["(maybe joining server, idk yet)"], true]
    ]},
  { region: "NA", code: "EDM", name: "EVERYBODY DANCE MEOW", tag: "", color: "#c9daf8", coach: "", fav: "Shyo/Dryad", fact: "",
    players: [
      ["JAYPEE", "letter J letter P", "JAYPEE", "he/him/his", "Duelist", false, []],
      ["james", "james", "james", "he/him", "Flex", true, []],
      ["hascan", "", "hascan", "he/him", "Flex", false, []],
      ["Li", "Li", "Li", "he/him", "Sentinel", false, []],
      ["Corina", "Co-ree-na", "Corina", "it/they/she", "Flex", false, ["I'm the only girl here on EDM, help."]]
    ]},
  { region: "NA", code: "DRX", name: "DRX", tag: "", color: "#c9daf8", coach: "", fav: "",
    fact: "We all hate each other and our team environment is really toxic. twon scammed my grandma",
    players: [
      ["Twon", "Twahn", "obmutescent", "she/they", "Flex", false, ["I taught Woup valorant"]],
      ["derpina", "der-pee-nuh", "derpina", "she/her", "Duelist", false, ["didn't know to look at my crosshair until gf of s3"]],
      ["woup", "woooop", "", "he/him", "Controller", true, ["I had to relearn Valorant on my own"]],
      ["Rudra", "rouh-dh-raaaaaaaaaa", "Rudra", "he/him", "Flex", false, ["Ex-Rocket league semi-pro somewhere"]],
      ["cooleo", "cool-eo", "", "he/him", "Flex", false, ["5400 hours on rust"]]
    ]},
  { region: "NA", code: "DEI", name: "Doofenshmirtz Evil Incorporated", tag: "", color: "#c9daf8", coach: "syaipanda", fav: "ballatw", fact: "",
    players: [
      ["haych", "h (british)", "haych", "any/all", "Sentinel", true, ["furry, can squat 250, better @ breach than snowfall"]],
      ["snowfall", "snoh-fawl", "Snowfall", "he/him", "Controller", true, ["i swam 8.2mi open water and swim competitively. play water polo. better @ breach than h. leg press 600"]],
      ["LazyNotTired", "bro if u cant pronunce this its geeg", "LazyNotTired", "he/him", "Initiator", false, ["my favorite agent is penis"]],
      ["slowready", "slou re-di", "slowready", "I'm/him", "Duelist", false, ["Sometimes I forget what the plan is immediately after being told the plan"]],
      ["Teklologik", "Tech-low-law-jik", "Teklologik", "he/him", "Duelist", false, ["I can run faster on land than snowfall can in water. I heckin love smiskis. plays breach worse than haych. killed lazy in peak"]],
      ["syaipanda", "sai-panda", "syaipanda", "she/her", "", false, ["I have 5 sivlings and all of us have been the highest rank in at least 1 game"], true]
    ]},
  { region: "NA", code: "CR", name: "CRazy Zigzagoon", tag: "", color: "#c9daf8", coach: "", fav: "", fact: "We are IGL :3. We have 4 senti players",
    players: [
      ["Jooah", "Joo - Ah", "jooah", "she/her", "Controller", true, ["i have a rowlet pokemon card collection im working on"]],
      ["Nolan", "Noh-lan", "Nolan", "he/him", "Sentinel", true, ["my bday is 4/20, i love the minions."]],
      ["Apple", "AP-uhl", "Apple", "he/him", "Flex", true, []],
      ["Nut", "Nu-uht", "Nut", "he/him", "Duelist", true, []],
      ["Ceiliuir", "Kell-lure", "Ceiliuir", "he/him", "Initiator", true, ["I live in Newfoundland which has one of 8 half hour time zones globally"]]
    ]},
  { region: "NA", code: "NRG", name: "Not Really Good", tag: "", color: "#c9daf8", coach: "", fav: "Chobra (Yang Jie lover)",
    fact: "Real heads pronounce our abbreviation as Enn-ong-Jie. Our logo is Chobra's favorite character from Fire Emblem Fortunes Weave; Yang Jie. An alcoholic monk & C tier unit (GODTIER?). Shoutout Isaac. Blitz and Hades LOOOOOVE Star Wars",
    players: [
      ["Blitz", "Bli-itz", "Blittz", "she/her", "Flex", true, ["Im him, her, and them"]],
      ["Darshan", "Dar-Shawn", "Darshan", "him", "Initiator", false, []],
      ["Hades", "Hay-deez", "Calloushades", "he/him", "Controller", false, ["I am adopted and from China. I am a huge movie nerd, make a sick reference"]],
      ["Ethan2", "Door-E-Toe/ Ethan2", "KaritoDorito", "he/him", "Duelist", false, ["I have a dinosaur tatoo :D"]],
      ["Valentia", "Val-N-tee-uh", "VALENTIA", "he/him", "Sentinel", false, ["Alleged vibes terrorist, ask me about my rum collection"]]
    ]},
  { region: "NA", code: "GENG", name: "Generally Goofy", tag: "", color: "#c9daf8", coach: "", fav: "Avast", fact: "we unc asf",
    players: [
      ["abstracq", "", "Abstracq", "he/him", "Duelist", false, []],
      ["masao", "", "Masao", "he/him", "Initiator", false, []],
      ["krspy", "chris-pee", "krspy", "she/her", "Sentinel", false, []],
      ["derpid", "", "derpid", "he/him", "Flex", false, []],
      ["tim", "indigo", "Indygo", "he/him", "Controller", true, ["Radiologic technologist by day"]]
    ]},
  { region: "EMEA", code: "NIP", name: "Name in Progress", tag: "NIP", color: "#ffe599", coach: "", fav: "Sliggy, TMV, Sideshow", fact: "",
    players: [
      ["Kaipo", "kai-po", "Kaipo", "they/them", "Duelist", false, ["Can only win on phoenix"]],
      ["SB", "Ess Bee", "SB", "he/him", "Sentinel", false, ["Can comminucate in 6 languages"]],
      ["Jinno", "Jin-oh", "Jinno", "he/him", "Controller", false, []],
      ["Pandyro", "Pan-Dee-Roh", "Pandyro", "he/him", "Flex", false, []],
      ["goofy", "gjo-phe", "goofy", "he/him", "Initiator", false, ["i play drums"]]
    ]},
  { region: "EMEA", code: "SOG", name: "The Sog", tag: "SOG", color: "#c9c9c9", coach: "", fav: "", fact: "revere the day that is dry for the sog is coming",
    players: [
      ["Charlotte", "shar-loot (oo as in book)", "Charlotte", "she/her", "Sentinel", false, ["casts game changers (#women)"]],
      ["Autumn", "autumn (?) aw-tm", "autumn", "she/her", "Duelist", true, ["\"my fun fact is i've only won on phoenix so far\" - kaipo"]],
      ["magmoz", "mag-moz (oz as in cause)", "magmoz", "he/him", "Initiator", false, ["a cishet male that snuck into this team (#women)"]],
      ["alet / luna", "ælət (a like in cat)", "alet", "she/her", "Flex", false, ["i play on a wired mouse (op18k), im gay, im a dork and a nerd about aim training"]],
      ["fayewars", "faye-wars (or just faye)", "fayewars", "she/her", "Controller", false, ["hi guys fayewars here did you know im the pcmt s1 grand finals mvp (fluke btw)"]]
    ]},
  { region: "EMEA", code: "FaZe", name: "Fabulous and Zesty", tag: "FaZe", color: "#e3a9c6", coach: "shovels03/linus", fav: "Sideshow and Bren + Aevilcat",
    fact: "Our average age is 23.6 which I think is one of the highest ones in the tournament",
    players: [
      ["thorny", "thor-nee", "thornyy", "he/him", "Flex", false, ["Top 21 player of Season 1 EMEA (out of 21 players)", "I also have over 2000 hours on Heartstone and a 400 day streak on discord wordle."]],
      ["Kramvi", "cram-vee", "", "he/him", "Initiator", false, ["2nd best Unc of S1 PCMT EMEA"]],
      ["nana", "nah-nah", "nana", "he/him", "Flex", false, ["winner of pcmt emea season 2"]],
      ["heef", "hee-f", "heeeeeeef", "he/him", "Controller", false, ["owner of an owl atlanta reign coffee mug"]],
      ["DragonflyOD", "dragonfly O Dee", "", "he/him", "Flex", false, ["winston mafia <- owner of a winton plushie"]]
    ]},
  { region: "EMEA", code: "LARP", name: "LARPIATÁN", tag: "", color: "#9fc5e8", coach: "", fav: "Eggman",
    fact: "Our team is fully Swedish-speaking which allows us to comm in our mother tongue. Ellie and mide were both tilted playing against each other during season 1.",
    players: [
      ["oddl", "o-duhl", "oddl", "he/him", "Duelist", false, ["I just finished my degree for 3D Game Art."]],
      ["Kirammen", "KEER-uh-min", "Kirammen", "he/him", "Flex", true, ["Used to coach Yessi"]],
      ["Ellie", "L-E (/ˈɛli/)", "bldyEllie", "they/them", "Sentinel", false, ["Pays for an adobe subscription"]],
      ["mide", "me-deh", "mide", "he/him", "Controller", false, ["played on LAN for the first time in 2004"]],
      ["synth", "sin-th", "synth", "he/him", "Initiator", false, ["Was once not washed at promod cod4.", "Studied games programming at uni."]]
    ]},
  { region: "EMEA", code: "XTC", name: "Xually Terribly Cursed", tag: "XTC", color: "#b4a7d6", coach: "MathMaterial", fav: "Shyo",
    fact: "This team has gone through 4 iterations of players (counting haych as interem 5th) and two different coaches, though it's only scrimmed with 2 rosters.",
    players: [
      ["Yessi", "Like in Jesse (we need to cook)", "Isha", "she/her", "Flex", false, [
        "I have worked on the construction of the 3rd biggest sea lock on this planet. The new lock in between the Western Scheldt and Ghent. With a size of 427 meters long and 55 meters wide. It's the size of the locks in the Panama Canal.",
        "I was a top 10 player in Clash Mini (creating 2 season long lasting meta's)",
        "I have a port wine stain on my elbow somewhat resembling a paw print",
        "I have watched the complete series of attack on titan over 40 times",
        "Over 55% of my aces (in comp) have been on BIND (including alt accounts)",
        "I got the first knife kill on pcmt emea",
        "I've got a combined 0 seconds on sage in competitive, unrated and swiftplay across all my accounts",
        "I made up all 3 names on my past 2 teams in pcmt (less than three [<3], Extra Traditional Comps / Xually Terribly CURSED [XTC])"]],
      ["sinder", "sin der", "sinderinho", "he/him", "Duelist", false, ["I fluked from immo 1 to immo 3 in one win streak following this and havent been close to hitting it since"]],
      ["Riyako/Riya", "As written (ri ya ko)", "Riyako ツ", "he/him", "Initiator", false, ["Addicted to buying skins and other in game accessories. I especially do have a weak point for objectively cute designs, gacha games and league skins."]],
      ["helvetica", "helvetika", "helvetica", "he/they", "Sentinel", true, [
        "i (probably) have the least lungs of any competitor (only one)",
        "i own five indentical furia jerseys, all with a mispelled username that isnt my own (i am not a fan of furia esports). I am deeply in love with Zidin and too afraid to say…"]],
      ["ZiDin", "z-eye-din", "ZiDin", "he/him", "Controller", false, ["i teach art and im like.. ok at it i guess"]]
    ]},
  { region: "EMEA", code: "HOT", name: "Honestly Outrageous Temperatures", tag: "", color: "#f6b26b", coach: "", fav: "Sliggy", fact: "",
    players: [
      ["shipty", "ship-tee", "shipty", "he/him", "Initiator", false, ["ive lived in 4 different countries in the last 4 years"]],
      ["Tonnoman", "To-noh", "Tonno", "he/him", "Flex", true, ["Got carried to season 1 win <3"]],
      ["Bi0", "by-o", "Bi0", "he/him", "Duelist", false, ["Despite my name I prefer most sciences over biology"]],
      ["Hioz", "hi-ioz", "Hioz", "he/him", "Sentinel", false, ["I was drinking with 50% of my Team allready"]],
      ["duck", "duh-k", "duck", "he/him", "Controller", false, ["i was a hangzhou spark fan back during owl"]]
    ]},
  { region: "EMEA", code: "ATLC", name: "ATLNTIC Esports", tag: "ATLC", color: "#e06666", coach: "Skyi", fav: "TMV", fact: "",
    players: [
      ["Bonkashi", "Bon-ka-shee", "", "they/them", "Controller", false, []],
      ["Night", "Night", "Night", "he/him", "Flex", false, []],
      ["Optimus", "", "", "he/him", "Initiator", false, []],
      ["Ria", "Ree-a", "", "she/her", "Duelist", false, []],
      ["Sky", "Sky", "Sky", "he/him", "Sentinel", true, []],
      ["Eve", "", "", "he/him", "Flex", false, [], true]
    ]},
  { region: "EMEA", code: "NOOT", name: "Penguin Patrol # Noot", tag: "", color: "#bcd9f2", coach: "", fav: "", fact: "you cannot anti strat a team that has no strats",
    players: [
      ["Jamit", "Jam (like strawberry jam) it", "jam1t", "he/him", "Sentinel", false, []],
      ["Haike", "Hi-cuh", "h4ike", "he/him", "Flex", true, []],
      ["King", "King", "King", "he/him", "Duelist", false, []],
      ["Taylor", "Tay Ler", "Taylor", "he/him", "Initiator", false, ["I love Valorant"]],
      ["Pengu", "Pen - goo", "Pengu", "he/him", "Controller", false, ["I love my wife <3"]],
      ["Kramvi", "cram-vee", "", "he/him", "Initiator", false, ["2nd best Unc of S1 PCMT EMEA"], true],
      ["becosh", "be-Kosh", "becosh", "he/him", "Flex", false, [], true]
    ]},
  { region: "EMEA", code: "SEAL", name: "Stay Seally", tag: "", color: "#d9d9d9", coach: "Ghrf6", fav: "Mimi", fact: "",
    players: [
      ["Gino", "I want to be pronounced GH…", "", "he/him", "Initiator", true, ["I was Immortal for exactly 2 games then never hit it again"]],
      ["Otaka", "", "Otaka", "he/him", "Duelist", false, ["I love Seals", "Try to be the best bait in pcmt", "Mom watches pcmt", "Listens to Deathcore so that i have the courage to fight the enemies"]],
      ["Eva", "like \"ever\" but with an a", "", "she/her", "Controller", false, []],
      ["Ahmed", "", "", "he/him", "Sentinel", false, ["The university team I was on beat both t2 sides we got to scrim"]],
      ["Dovie", "Duh-vie", "Dovie", "mae/maer", "Flex", false, ["ai recently* finished the entire warrior cats mainline (50 books and ~4million words) in 42 days"]]
    ]}
];
// Riot IDs: add a line per player, e.g.  "Kaipo": "Kaipo#1234",
var PCMT_MEDIA_RIOT_IDS = {
};
