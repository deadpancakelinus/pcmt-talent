// PCMT Hub
// the stats come from the fantasy site (same data.js / players.js / season-teams.js it uses)
// notes, vod links and clips get saved in supabase

const SUPABASE_URL = 'https://wwrsavqipkxvdsxcemos.supabase.co'
const SUPABASE_KEY = 'sb_publishable_e8v-uyAo4fnvwJCHUVA5FQ_LXR6yYM7' // publishable key, its fine to be public
const FANTASY = 'https://fantasy.pcmt.gg/'
const BACKUP = 'snapshot/' // only used if the fantasy site cant be reached
const CHECK_EVERY = 5 // minutes between checking for new results

// only log in / save to supabase on the real site. anywhere else its just a test copy
// the real site = any address with pcmt-talent in it (cloudflare sometimes adds extra bits to the name)
const isLive = location.hostname.includes('pcmt-talent') || location.hostname.endsWith('pcmt.gg')

let dataFrom = FANTASY
let lastLoaded = 0
let lastResults = null
let session = null
let me = null
let isAdmin = false  // admin or manager
let myRole = 'viewer' // manager / admin / talent / viewer
const ROLE_NAMES = { manager: 'Manager', admin: 'Admin', talent: 'Talent', viewer: 'Viewer' }

function canTalent() { return ['talent', 'admin', 'manager'].includes(myRole) }
function canAdmin() { return ['admin', 'manager'].includes(myRole) }

// the "join as talent" link is the site with ?join=CODE on the end. save the code so it survives the discord login
try {
  let joinCode = new URLSearchParams(location.search).get('join')
  if (joinCode) {
    localStorage.setItem('talent-join', joinCode)
    history.replaceState(null, '', location.pathname + location.hash)
  }
} catch (e) {}

// season data
let players = {}
let siteTeams = {}
let seasonTeams = {}
let games = []
let gamesByKey = {}
let seasons = []
let statsCache = {}

// saved stuff
let notes = []
let vods = {}
let clips = []
let facts = []
let logRows = []
let sheetEdits = {} // team sheets that were edited on the site (code -> saved sheet)

// what you're looking at
let currentPage = 'stats'
let currentSeason = null
let currentGame = null
let noteFilter = ''
let vodShow = 'all'
let openGames = {}
let dbView = 'players'
let dbSort = { players: ['RT', -1], series: ['start', -1], maps: ['start', -1] }
let selectedPlayer = null
let teamsRegion = 'NA'
let teamsRoles = []
let teamsPicked = []
let teamsOpen = {}
let factType = ''
let editingFact = null
let logItem = ''
let editingSheet = null // code of the team sheet being edited
let sheetDraft = null   // copy of it while editing

const NOTE_KINDS = { fact: 'Fact', story: 'Storyline', say: 'Say it', prod: 'Prod' }


// ---------- little helpers ----------

function $(id) {
  return document.getElementById(id)
}

// makes text safe to put in the page (player names, notes etc)
function clean(text) {
  if (text == null) return ''
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// lowercase and no accents, for searching
function simple(text) {
  return String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

function oneDecimal(n) { return n == null || isNaN(n) ? '-' : n.toFixed(1) }
function twoDecimals(n) { return n == null || isNaN(n) ? '-' : n.toFixed(2) }
function noDecimals(n) { return n == null || isNaN(n) ? '-' : String(Math.round(n)) }
function plusMinus(n) { return (n > 0 ? '+' : '') + Math.round(n) }

// all times are shown in eastern time
function easternTime(ms, options) {
  return new Date(ms).toLocaleString('en-US', Object.assign({ timeZone: 'America/New_York' }, options))
}
function gameTime(ms) {
  return easternTime(ms, { weekday: 'short', month: 'short', day: 'numeric' }) + ', ' + easternTime(ms, { hour: 'numeric', minute: '2-digit' }) + ' ET'
}
function shortDate(ms) {
  return easternTime(ms, { month: 'short', day: 'numeric' })
}
function timeAgo(ms) {
  let secs = (Date.now() - ms) / 1000
  if (secs < 60) return 'just now'
  if (secs < 3600) return Math.floor(secs / 60) + ' min ago'
  if (secs < 86400) return Math.floor(secs / 3600) + ' h ago'
  return shortDate(ms)
}

function showMessage(text) {
  let t = $('toast')
  t.textContent = text
  t.style.display = 'block'
  clearTimeout(showMessage.timer)
  showMessage.timer = setTimeout(() => { t.style.display = 'none' }, 5000)
}

// only allow proper https links
function goodLink(url) {
  url = String(url || '').trim()
  if (/^https:\/\/[^\s"'<>]+$/i.test(url)) return url
  return ''
}

function readLocalText(key) {
  try { return localStorage.getItem(key) } catch (e) { return null }
}

function saveLocal(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch (e) {}
}
function readLocal(key) {
  try { return JSON.parse(localStorage.getItem(key)) } catch (e) { return null }
}


// ---------- loading the season data ----------

function loadScript(url) {
  return new Promise((resolve, reject) => {
    let s = document.createElement('script')
    s.src = url
    s.onload = () => { s.remove(); resolve() }
    s.onerror = () => { s.remove(); reject(new Error('could not load ' + url)) }
    document.head.appendChild(s)
  })
}

async function loadSeasonData() {
  let t = Date.now() // so the browser doesnt use an old copy
  try {
    // the last 5 are for the facts finder (every season's stats, rosters, box scores, power rankings, agents)
    let files = ['data.js', 'players.js', 'season-teams.js', 'trumps-cards.js', 'rosters.js', 'series-stats.js', 'rankings.js', 'losersq-data.js']
    await Promise.all(files.map(f => loadScript(dataFrom + f + '?t=' + t)))
  } catch (err) {
    if (dataFrom == FANTASY) {
      dataFrom = BACKUP
      return loadSeasonData()
    }
    throw err
  }
  lastLoaded = Date.now()
}

// "https://pcmt.gg/events/s4-na/..." -> "s4-na"
function seasonFromUrl(url) {
  let m = /\/events\/([^/]+)\//.exec(url || '')
  return m ? m[1] : 'other'
}

// "s4-na" -> "NA Season 4"
function seasonName(id) {
  let m = /^s(\d+)-(na|emea)$/i.exec(id)
  return m ? m[2].toUpperCase() + ' Season ' + m[1] : id
}

// "s4-na" -> "NA S4"
function seasonShort(id) {
  let m = /^s(\d+)-(na|emea)$/i.exec(id)
  return m ? m[2].toUpperCase() + ' S' + m[1] : id
}

function stageFromUrl(url) {
  let g = /-group-([a-z])-/i.exec(url || '')
  if (g) return 'Group ' + g[1].toUpperCase()
  if (/playoff/i.test(url || '')) return 'Playoffs'
  if (/final/i.test(url || '')) return 'Finals'
  return 'Season'
}

// turns the fantasy site's data into the stuff this page uses
function setupData() {
  players = {}
  siteTeams = {}
  seasonTeams = {}
  games = []
  gamesByKey = {}
  statsCache = {}

  for (let p of window.PCMT_SITE_PLAYERS || []) players[p.id] = p
  for (let t of window.PCMT_SITE_TEAMS || []) {
    // some codes got reused, prefer the team that isnt retired
    if (!siteTeams[t.code] || (siteTeams[t.code].retired && !t.retired)) siteTeams[t.code] = t
  }
  for (let s of window.PCMT_SEASON_TEAMS || []) {
    seasonTeams[s.event] = {}
    for (let t of s.teams || []) seasonTeams[s.event][t.label] = t
  }

  // played games
  for (let r of window.PCMT_RESULTS || []) {
    let g = {
      key: r.start + '|' + r.a + '|' + r.b,
      season: seasonFromUrl(r.url),
      region: r.region,
      start: Date.parse(r.start),
      a: r.a,
      b: r.b,
      winner: r.winner,
      url: r.url,
      stage: stageFromUrl(r.url),
      played: true,
      maps: (r.maps || []).filter(m => m && m.map),
      stats: r.stats || {},
      score: [0, 0]
    }
    for (let m of g.maps) {
      if (m.a > m.b) g.score[0]++
      else if (m.b > m.a) g.score[1]++
    }
    if (!g.winner) g.winner = g.score[0] > g.score[1] ? g.a : g.score[1] > g.score[0] ? g.b : null
    games.push(g)
    gamesByKey[g.key] = g
  }

  // schedule (upcoming games)
  for (let m of window.PCMT_MATCHES || []) {
    let key = m.start + '|' + m.a + '|' + m.b
    if (gamesByKey[key]) { gamesByKey[key].bo = m.bo; continue }
    let start = Date.parse(m.start)
    // skip it if we already have a result for the same teams that day
    let already = games.some(g => g.a == m.a && g.b == m.b && Math.abs(g.start - start) < 18 * 3600000)
    if (already) continue
    let g = { key: key, season: seasonFromUrl(m.url), region: m.region, start: start, a: m.a, b: m.b, url: m.url, bo: m.bo,
      stage: stageFromUrl(m.url), played: false, maps: [], stats: {}, score: [0, 0] }
    games.push(g)
    gamesByKey[key] = g
  }
  games.sort((x, y) => x.start - y.start)

  // list of seasons (only ones with results or games coming up soon)
  let list = {}
  for (let g of games) {
    if (!list[g.season]) list[g.season] = { id: g.season, name: seasonName(g.season), region: g.region, played: 0, last: 0, first: Infinity }
    let s = list[g.season]
    if (g.played) s.played++
    s.last = Math.max(s.last, g.start)
    s.first = Math.min(s.first, g.start)
  }
  seasons = Object.values(list)
    .filter(s => s.played > 0 || s.first < Date.now() + 60 * 86400000)
    .sort((x, y) => y.last - x.last)
  // only the current season for each region (old seasons still count for all-time records)
  let seenRegion = {}
  seasons = seasons.filter(x => {
    if (seenRegion[x.region]) return false
    seenRegion[x.region] = true
    return true
  })

  // work out which team each player played for in each game
  // (subs aren't on a roster so they go on whichever side is short a player)
  for (let g of games) {
    if (!g.played) continue
    g.side = {}
    let count = {}
    count[g.a] = 0
    count[g.b] = 0
    let ids = Object.keys(g.stats)
    for (let id of ids) {
      let p = players[id]
      if (p && (p.team == g.a || p.team == g.b)) {
        g.side[id] = p.team
        count[p.team]++
      }
    }
    for (let id of ids) {
      if (g.side[id]) continue
      let t
      if (count[g.a] < 5 && count[g.a] <= count[g.b]) t = g.a
      else if (count[g.b] < 5) t = g.b
      else t = count[g.a] <= count[g.b] ? g.a : g.b
      g.side[id] = t
      count[t]++
    }
  }

  // used to tell if anything new came in
  return games.filter(g => g.played).map(g => g.key).join(',') + '|' + games.length
}

function team(code, season) {
  let fromSeason = seasonTeams[season] && seasonTeams[season][code]
  let fromSite = siteTeams[code] || {}
  let logo = (fromSeason && fromSeason.logo) || fromSite.logo
  return {
    code: code,
    name: (fromSeason && fromSeason.name) || fromSite.name || code,
    color: (fromSeason && fromSeason.color) || fromSite.color || '#888',
    logo: logo ? dataFrom + logo : ''
  }
}

// team logo + code (or full name)
function teamTag(code, season, fullName) {
  let t = team(code, season)
  let pic = t.logo
    ? `<img src="${clean(t.logo)}" alt="" onerror="this.style.display='none'">`
    : `<span class="swatch" style="background:${clean(t.color)}"></span>`
  return `<span class="team" title="${clean(t.name)}">${pic}${clean(fullName ? t.name : code)}</span>`
}

function playerName(id) {
  if (players[id]) return players[id].name
  return String(id).replace(/^~/, '') // subs come through as ~name
}
function playerRole(id) {
  return players[id] ? players[id].role : 'sub'
}

// is this player on the current roster for that region
function onCurrentRoster(id, g) {
  if (/-s\d+$/.test(id)) return g.region == 'NA'
  let t = siteTeams[players[id].team]
  return players[id].team && !(t && t.retired)
}


// ---------- adding up the stats ----------
// season can be "s4-na" or "*NA" for every season in that region

function getStats(season) {
  if (statsCache[season]) return statsCache[season]

  let allTime = season.startsWith('*')
  let seasonGames = games.filter(g => allTime ? g.region == season.slice(1) : g.season == season)
  let played = seasonGames.filter(g => g.played)
  let P = {}  // players
  let T = {}  // teams
  let rows = []   // one row per player per game
  let mapRows = []

  function getTeam(code) {
    if (!T[code]) T[code] = { code: code, sw: 0, sl: 0, mw: 0, ml: 0, rf: 0, ra: 0, pool: {}, form: [], stage: null, games: [] }
    return T[code]
  }

  for (let g of seasonGames) {
    getTeam(g.a).stage = getTeam(g.a).stage || g.stage
    getTeam(g.b).stage = getTeam(g.b).stage || g.stage
  }

  for (let g of played) {
    let A = getTeam(g.a)
    let B = getTeam(g.b)
    A.games.push(g)
    B.games.push(g)
    if (g.winner == g.a) { A.sw++; B.sl++; A.form.push('W'); B.form.push('L') }
    else if (g.winner == g.b) { B.sw++; A.sl++; B.form.push('W'); A.form.push('L') }

    for (let m of g.maps) {
      A.rf += m.a; A.ra += m.b
      B.rf += m.b; B.ra += m.a
      if (!A.pool[m.map]) A.pool[m.map] = { w: 0, l: 0, rd: 0 }
      if (!B.pool[m.map]) B.pool[m.map] = { w: 0, l: 0, rd: 0 }
      if (m.a > m.b) { A.mw++; B.ml++; A.pool[m.map].w++; B.pool[m.map].l++ }
      else if (m.b > m.a) { B.mw++; A.ml++; B.pool[m.map].w++; A.pool[m.map].l++ }
      A.pool[m.map].rd += m.a - m.b
      B.pool[m.map].rd += m.b - m.a

      let top = null
      for (let id in (m.k || {})) {
        if (!top || m.k[id] > m.k[top]) top = id
      }
      mapRows.push({ g: g, m: m, top: top })
    }

    for (let id in g.stats) {
      let v = g.stats[id] // [K, D, A, FK, ACS, KAST, ADR, rating]
      let tm = g.side[id]
      let opp = tm == g.a ? g.b : g.a
      // maps this player was in
      let theirMaps = g.maps.filter(m => !m.k || Object.keys(m.k).length == 0 || m.k[id] != null)
      if (theirMaps.length == 0) theirMaps = g.maps
      let rounds = 0
      for (let m of theirMaps) rounds += m.a + m.b
      if (rounds == 0) rounds = 1

      let row = {
        id: id, g: g, team: tm, opp: opp, won: g.winner == tm,
        K: v[0], D: v[1], A: v[2], FK: v[3], ACS: v[4], KAST: v[5], ADR: v[6], RT: v[7],
        maps: theirMaps.length, rounds: rounds,
        mapKills: theirMaps.map(m => ({ map: m.map, k: m.k ? m.k[id] : null }))
      }
      rows.push(row)

      if (!P[id]) {
        P[id] = { id: id, name: playerName(id), role: playerRole(id), sub: !players[id], team: tm, teams: {},
          series: 0, maps: 0, rounds: 0, K: 0, D: 0, A: 0, FK: 0, acsTotal: 0, kastTotal: 0, adrTotal: 0, rtTotal: 0,
          rows: [], bestMap: null, bestGame: null }
      }
      let p = P[id]
      p.team = tm
      p.teams[tm] = true
      p.series++
      p.maps += row.maps
      p.rounds += rounds
      p.K += row.K
      p.D += row.D
      p.A += row.A
      p.FK += row.FK
      // weight the averages by rounds played
      p.acsTotal += row.ACS * rounds
      p.kastTotal += row.KAST * rounds
      p.adrTotal += row.ADR * rounds
      p.rtTotal += row.RT * rounds
      p.rows.push(row)
      for (let mk of row.mapKills) {
        if (mk.k != null && (!p.bestMap || mk.k > p.bestMap.k)) p.bestMap = { k: mk.k, map: mk.map, opp: opp }
      }
      if (!p.bestGame || row.ACS > p.bestGame.ACS) p.bestGame = row
    }
  }

  for (let id in P) {
    let p = P[id]
    p.ACS = p.acsTotal / p.rounds
    p.KAST = p.kastTotal / p.rounds
    p.ADR = p.adrTotal / p.rounds
    p.RT = p.rtTotal / p.rounds
    p.KD = p.D ? p.K / p.D : p.K
    p.PM = p.K - p.D
    p.FKm = p.maps ? p.FK / p.maps : 0
  }

  for (let code in T) {
    let t = T[code]
    t.rd = t.rf - t.ra
    // current streak
    let last = t.form[t.form.length - 1]
    let n = 0
    for (let i = t.form.length - 1; i >= 0 && t.form[i] == last; i--) n++
    t.streak = last ? last + n : null
  }

  let result = { season: season, allTime: allTime, games: seasonGames, played: played, P: P, T: T, rows: rows, mapRows: mapRows }
  statsCache[season] = result
  return result
}

function seasonGames(season) {
  return games.filter(g => g.season == season)
}

// the next game coming up (or the last one played)
function nextGame(season) {
  let list = seasonGames(season)
  let upcoming = list.find(g => !g.played && g.start > Date.now() - 4 * 3600000)
  if (upcoming) return upcoming
  let done = list.filter(g => g.played)
  return done[done.length - 1] || list[0] || null
}

function gameLabel(g) {
  return g.a + ' vs ' + g.b + ' - ' + (g.played ? g.score[0] + '-' + g.score[1] + ' - ' : '') + easternTime(g.start, { weekday: 'short', month: 'short', day: 'numeric' })
}

// <option>s for picking a game
function gameOptions(season, selected, withGeneral) {
  let list = seasonGames(season)
  let upcoming = list.filter(g => !g.played && g.start > Date.now() - 4 * 3600000)
  let done = list.filter(g => g.played).reverse()
  let html = ''
  if (withGeneral) html += '<option value="">General note (no game)</option>'
  if (upcoming.length) {
    html += '<optgroup label="Upcoming">'
    for (let g of upcoming) html += `<option value="${clean(g.key)}" ${g.key == selected ? 'selected' : ''}>${clean(gameLabel(g))}</option>`
    html += '</optgroup>'
  }
  if (done.length) {
    html += '<optgroup label="Played">'
    for (let g of done) html += `<option value="${clean(g.key)}" ${g.key == selected ? 'selected' : ''}>${clean(gameLabel(g))}</option>`
    html += '</optgroup>'
  }
  return html
}


// ---------- media sheets (teams-data.js) ----------

// team sheets = whats in teams-data.js, with any edits from the site on top
function allSheets() {
  let list = []
  let riot = window.PCMT_MEDIA_RIOT_IDS || {}
  for (let t of window.PCMT_MEDIA_TEAMS || []) {
    if (sheetEdits[t.code]) continue
    // copy it so editing doesnt change the original
    let copy = JSON.parse(JSON.stringify(t))
    for (let p of copy.players) p[8] = p[8] || riot[p[0]] || ''
    list.push(copy)
  }
  for (let code in sheetEdits) {
    if (!sheetEdits[code].deleted) list.push(sheetEdits[code].data)
  }
  // keep the order from teams-data.js, new teams at the end
  let order = (window.PCMT_MEDIA_TEAMS || []).map(t => t.code)
  list.sort((a, b) => (order.includes(a.code) ? order.indexOf(a.code) : 999) - (order.includes(b.code) ? order.indexOf(b.code) : 999))
  return list
}

let mediaLookup = null

function buildMediaLookup() {
  mediaLookup = {}
  for (let t of allSheets()) {
    for (let p of t.players) {
      let info = { say: p[1], spectra: p[2], pronouns: p[3], role: p[4], igl: !!p[5], facts: p[6] || [], sub: !!p[7] }
      // match on name, spectra name and each part of names like "Dino / DinoNuggies"
      let names = [p[0], p[2]].concat(String(p[0]).split('/'))
      for (let n of names) {
        let k = simple(n).replace(/[^a-z0-9]/g, '')
        if (!k) continue
        let key = k + '|' + t.code
        if (!mediaLookup[key] || mediaLookup[key].sub) mediaLookup[key] = info
      }
    }
  }
}

function mediaPlayer(name, teamCode) {
  if (!mediaLookup) buildMediaLookup()
  return mediaLookup[simple(name).replace(/[^a-z0-9]/g, '') + '|' + teamCode] || null
}

function mediaTeam(code) {
  return allSheets().find(t => t.code == code) || null
}


// ---------- supabase ----------

// login only lasts an hour so this gets a new one
// NOTE supabase kills the whole login if the same refresh token gets used twice
// (app + a browser tab were both doing it = random logouts). so always use the newest one
// from localStorage and only 1 window refreshes at a time
// true = ok, false = login is dead, null = cant reach server
async function refreshLogin(force) {
  let stored = readLocal('talent-auth')
  if (stored && stored.refresh_token && (!session || stored.expires_at > session.expires_at)) session = stored
  if (!session || !session.refresh_token) return false
  if (!force && session.expires_at - Date.now() > 120000) return true
  if (navigator.locks) return navigator.locks.request('talent-refresh', () => swapToken(force))
  return swapToken(force)
}

async function swapToken(force) {
  // another tab already did it?
  let stored = readLocal('talent-auth')
  if (stored && stored.refresh_token && stored.refresh_token != session.refresh_token) {
    session = stored
    if (session.expires_at - Date.now() > 120000) return true
  }
  if (!force && session.expires_at - Date.now() > 120000) return true
  let res
  try {
    res = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: session.refresh_token })
    })
  } catch (e) {
    return null // offline (laptop just woke up etc) dont log out
  }
  if (res.ok) {
    let data = await res.json()
    if (data && data.access_token) {
      session = { access_token: data.access_token, refresh_token: data.refresh_token, expires_at: Date.now() + (data.expires_in || 3600) * 1000 }
      saveLocal('talent-auth', session)
      return true
    }
  }
  if (res.status == 400 || res.status == 401) return false
  return null
}

async function db(path, method, body, prefer, retried) {
  await refreshLogin()
  let headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }
  if (session) headers.Authorization = 'Bearer ' + session.access_token
  if (prefer) headers.Prefer = prefer
  let res = await fetch(SUPABASE_URL + path, { method: method || 'GET', headers: headers, body: body ? JSON.stringify(body) : undefined })
  let text = await res.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch (e) { data = text }
  // expired, refresh + try again once
  if (res.status == 401 && session && !retried) {
    let ok = await refreshLogin(true)
    if (ok) return db(path, method, body, prefer, true)
  }
  if (!res.ok) {
    let err = new Error((data && (data.message || data.msg || data.error_description)) || 'request failed (' + res.status + ')')
    err.status = res.status
    throw err
  }
  return data
}

// these save to supabase on the real site, or to this browser on a test copy

async function loadNotes() {
  if (!isLive) { notes = readLocal('talent-test-notes') || []; return }
  notes = await db('/rest/v1/talent_notes?select=*&order=created_at.desc&limit=2000') || []
}

async function addNote(note) {
  note.author_name = me.name
  if (!isLive) {
    note.id = Date.now()
    note.author = 'me'
    note.created_at = new Date().toISOString()
    notes.unshift(note)
    saveLocal('talent-test-notes', notes)
    testLog('added', 'note', note, note.body)
    return
  }
  let saved = await db('/rest/v1/talent_notes', 'POST', note, 'return=representation')
  notes.unshift(saved[0])
}

async function deleteNote(id) {
  let note = notes.find(n => n.id == id)
  if (isLive) await db('/rest/v1/talent_notes?id=eq.' + encodeURIComponent(id), 'DELETE')
  notes = notes.filter(n => n.id != id)
  if (!isLive) {
    saveLocal('talent-test-notes', notes)
    if (note) testLog('deleted', 'note', note, note.body)
  }
}

async function pinNote(note) {
  if (isLive) await db('/rest/v1/talent_notes?id=eq.' + encodeURIComponent(note.id), 'PATCH', { pinned: !note.pinned })
  note.pinned = !note.pinned
  if (!isLive) {
    saveLocal('talent-test-notes', notes)
    testLog(note.pinned ? 'pinned' : 'unpinned', 'note', note, note.body)
  }
}

async function loadVods() {
  if (!isLive) {
    vods = readLocal('talent-test-vods') || {}
    clips = readLocal('talent-test-clips') || []
    return
  }
  let rows = await db('/rest/v1/talent_vods?select=series,vod_url&limit=5000') || []
  vods = {}
  for (let r of rows) vods[r.series] = r.vod_url
  clips = await db('/rest/v1/talent_clips?select=*&order=created_at.asc&limit=5000') || []
}

async function saveVod(key, season, url) {
  if (isLive) {
    await db('/rest/v1/talent_vods', 'POST', { series: key, event: season, vod_url: url || null, updated_at: new Date().toISOString() }, 'resolution=merge-duplicates')
  }
  let oldUrl = vods[key]
  vods[key] = url || null
  if (!isLive) {
    saveLocal('talent-test-vods', vods)
    testLog(!url ? 'deleted' : oldUrl ? 'edited' : 'added', 'vod', { series: key }, url || oldUrl, url && oldUrl ? oldUrl : null)
  }
}

async function addClip(clip) {
  if (!isLive) {
    clip.id = Date.now()
    clips.push(clip)
    saveLocal('talent-test-clips', clips)
    testLog('added', 'clip', { series: clip.series }, clip.title + ' - ' + clip.url)
    return
  }
  let saved = await db('/rest/v1/talent_clips', 'POST', clip, 'return=representation')
  clips.push(saved[0])
}

async function deleteClip(id) {
  let clip = clips.find(c => c.id == id)
  if (isLive) await db('/rest/v1/talent_clips?id=eq.' + encodeURIComponent(id), 'DELETE')
  clips = clips.filter(c => c.id != id)
  if (!isLive) {
    saveLocal('talent-test-clips', clips)
    if (clip) testLog('deleted', 'clip', { series: clip.series }, clip.title + ' - ' + clip.url)
  }
}

// facts

async function loadFacts() {
  if (!isLive) { facts = readLocal('talent-test-facts') || []; return }
  facts = await db('/rest/v1/talent_facts?select=*&order=updated_at.desc&limit=5000') || []
}

async function addFact(fact) {
  fact.season = currentSeason
  fact.created_by_name = me.name
  fact.updated_by_name = me.name
  if (!isLive) {
    fact.id = Date.now()
    fact.created_at = fact.updated_at = new Date().toISOString()
    facts.unshift(fact)
    saveLocal('talent-test-facts', facts)
    testLog('added', 'fact', fact, fact.body)
    return
  }
  let saved = await db('/rest/v1/talent_facts', 'POST', fact, 'return=representation')
  facts.unshift(saved[0])
}

async function editFact(fact, text) {
  let oldText = fact.body
  if (isLive) {
    await db('/rest/v1/talent_facts?id=eq.' + encodeURIComponent(fact.id), 'PATCH', { body: text, updated_by_name: me.name, updated_at: new Date().toISOString() })
  }
  fact.body = text
  fact.updated_by_name = me.name
  fact.updated_at = new Date().toISOString()
  if (!isLive) {
    saveLocal('talent-test-facts', facts)
    testLog('edited', 'fact', fact, text, oldText)
  }
}

async function deleteFact(id) {
  let fact = facts.find(f => f.id == id)
  if (isLive) await db('/rest/v1/talent_facts?id=eq.' + encodeURIComponent(id), 'DELETE')
  facts = facts.filter(f => f.id != id)
  if (!isLive) {
    saveLocal('talent-test-facts', facts)
    if (fact) testLog('deleted', 'fact', fact, fact.body)
  }
}

// team sheets

async function loadSheets() {
  if (!isLive) { sheetEdits = readLocal('talent-test-sheets') || {}; mediaLookup = null; return }
  let rows = await db('/rest/v1/talent_sheets?select=*&limit=500') || []
  sheetEdits = {}
  for (let r of rows) sheetEdits[r.code] = r
  mediaLookup = null
}

async function saveSheet(sheet, change, deleting) {
  let row = { code: sheet.code, region: sheet.region, data: sheet, deleted: !!deleting, last_change: change.slice(0, 1000), updated_by_name: me.name, updated_at: new Date().toISOString() }
  let isNew = !mediaTeam(sheet.code) && !sheetEdits[sheet.code]
  if (isLive) {
    await db('/rest/v1/talent_sheets', 'POST', row, 'resolution=merge-duplicates')
  }
  sheetEdits[sheet.code] = row
  mediaLookup = null
  if (!isLive) {
    saveLocal('talent-test-sheets', sheetEdits)
    testLog(deleting ? 'deleted' : isNew ? 'added' : 'edited', 'sheet', { team: sheet.code }, change)
  }
}

// the log
// on the real site the database writes the log by itself (see talent-setup.sql) so nobody can skip it
// on a test copy there's no database so we write it here instead

async function loadLog() {
  if (!isLive) { logRows = readLocal('talent-test-log') || []; return }
  logRows = await db('/rest/v1/talent_log?select=*&order=created_at.desc&limit=1000') || []
}

function testLog(action, item, thing, details, oldText) {
  if (isLive) return
  let row = {
    id: Date.now() + Math.random(),
    created_at: new Date().toISOString(),
    who_name: me.name,
    action: action,
    item: item,
    series: thing.series || null,
    team: thing.team || (thing.teams || []).join(', ') || null,
    player: thing.player_name || (thing.players || []).join(', ') || null,
    details: details || null,
    old_text: oldText || null
  }
  logRows.unshift(row)
  saveLocal('talent-test-log', logRows.slice(0, 1000))
}

function canDelete(note) {
  return canAdmin() || (canTalent() && (note.author == 'me' || (me && note.author == me.id)))
}


// ---------- notes ----------

function noteHtml(n, hideGame) {
  let about = []
  let g = n.series && gamesByKey[n.series]
  if (g && !hideGame) about.push(g.a + ' vs ' + g.b + ' (' + shortDate(g.start) + ')')
  if (n.series && String(n.series).startsWith('hl|')) about.push(gameName(n.series))
  for (let t of n.teams || []) about.push(t)
  for (let p of n.players || []) about.push(playerName(p))

  let html = `<div class="note ${n.pinned ? 'pinned' : ''}">`
  if (canDelete(n)) html += `<button class="x" data-delete-note="${clean(n.id)}" title="Delete">X</button>`
  if (canDelete(n)) html += `<button class="x" data-pin-note="${clean(n.id)}" title="${n.pinned ? 'Unpin' : 'Pin to the top'}">${n.pinned ? 'Unpin' : 'Pin'}</button>`
  html += `<span class="tag ${clean(n.kind)}">${clean(NOTE_KINDS[n.kind] || n.kind)}</span> `
  html += `<span class="small">${clean(n.author_name || 'Talent')} - ${clean(timeAgo(Date.parse(n.created_at)))}</span>`
  html += `<p>${clean(n.body)}</p>`
  if (about.length) html += `<span class="small">About: ${clean(about.join(', '))}</span>`
  html += '</div>'
  return html
}

function sortNotes(list) {
  return list.slice().sort((a, b) => (b.pinned - a.pinned) || (Date.parse(b.created_at) - Date.parse(a.created_at)))
}

// notes for a game, plus notes tagged with either team or their players
function notesForGame(g) {
  if (!g) return []
  let teams = [g.a, g.b]
  let st = getStats(g.season)
  return sortNotes(notes.filter(n => {
    if (n.series == g.key) return true
    if (n.series && gamesByKey[n.series] && gamesByKey[n.series].season != g.season) return false
    if ((n.teams || []).some(t => teams.includes(t))) return true
    return (n.players || []).some(p => st.P[p] && teams.includes(st.P[p].team))
  }))
}

function notesForSeason(season) {
  return notes.filter(n => !n.series || !gamesByKey[n.series] || gamesByKey[n.series].season == season)
}


// ---------- FACTS SHEET ----------

function teamFacts(code, g, st) {
  let t = st.T[code]
  let facts = []
  if (!t || t.sw + t.sl == 0) {
    facts.push('First series of ' + clean(seasonName(g.season)) + '.')
    return facts
  }
  facts.push(`<b>${t.sw}-${t.sl}</b> in series, <b>${t.mw}-${t.ml}</b> in maps, round diff <b>${plusMinus(t.rd)}</b>.`)
  if (t.streak && parseInt(t.streak.slice(1)) >= 2) {
    facts.push((t.streak[0] == 'W' ? 'Won' : 'Lost') + ` their last <b>${t.streak.slice(1)}</b> series.`)
  }

  let pool = Object.keys(t.pool).map(m => ({ map: m, w: t.pool[m].w, l: t.pool[m].l, rd: t.pool[m].rd }))
  pool.sort((a, b) => (b.w - b.l) - (a.w - a.l) || b.rd - a.rd)
  if (pool.length) facts.push(`Best map: <b>${clean(pool[0].map)}</b> (${pool[0].w}-${pool[0].l}, ${plusMinus(pool[0].rd)} rounds).`)
  let worst = pool[pool.length - 1]
  if (pool.length > 1 && worst.l > 0) facts.push(`Toughest map: <b>${clean(worst.map)}</b> (${worst.w}-${worst.l}).`)

  let squad = Object.values(st.P).filter(p => p.team == code)
  let topRated = squad.slice().sort((a, b) => b.RT - a.RT)[0]
  if (topRated) facts.push(`Top rated: <b>${clean(topRated.name)}</b>, ${twoDecimals(topRated.RT)} rating and ${noDecimals(topRated.ACS)} ACS.`)
  let topFK = squad.slice().sort((a, b) => b.FK - a.FK)[0]
  if (topFK && topFK.FK) facts.push(`Most first kills: <b>${clean(topFK.name)}</b>, ${topFK.FK} in ${topFK.maps} map${topFK.maps == 1 ? '' : 's'}.`)
  let bigMap = squad.filter(p => p.bestMap).sort((a, b) => b.bestMap.k - a.bestMap.k)[0]
  if (bigMap) facts.push(`Biggest map: <b>${clean(bigMap.name)}</b> dropped ${bigMap.bestMap.k} kills on ${clean(bigMap.bestMap.map)} vs ${clean(bigMap.bestMap.opp)}.`)

  let before = t.games.filter(x => x.start < g.start || !g.played)
  let last = before[before.length - 1] || t.games[t.games.length - 1]
  if (last) {
    let won = last.winner == code
    let opp = last.a == code ? last.b : last.a
    let sc = last.a == code ? last.score : [last.score[1], last.score[0]]
    let maps = last.maps.map(m => clean(m.map) + ' ' + (last.a == code ? m.a + '-' + m.b : m.b + '-' + m.a)).join(', ')
    facts.push(`Last series: ${won ? 'beat' : 'lost to'} <b>${clean(opp)}</b> ${sc[0]}-${sc[1]} (${maps}).`)
  }
  return facts
}

function teamCard(code, g, st) {
  let t = team(code, g.season)
  let x = st.T[code] || { sw: 0, sl: 0, mw: 0, ml: 0, rd: 0, form: [] }
  let media = mediaTeam(code)
  let html = '<div class="team-card" style="border-top:3px solid ' + clean(t.color) + '">'
  if (t.logo) html += `<img class="logo" src="${clean(t.logo)}" alt="" onerror="this.style.display='none'">`
  html += `<h3>${clean(t.name)}</h3>`
  html += `<span class="small">${clean(code)} - ${clean(x.stage || g.stage)}${media && media.coach ? ' - Coach ' + clean(media.coach) : ''}</span>`
  html += '<div class="stat-boxes">'
  html += `<div>Series<b>${x.sw}-${x.sl}</b></div>`
  html += `<div>Maps<b>${x.mw}-${x.ml}</b></div>`
  html += `<div>Round diff<b>${plusMinus(x.rd)}</b></div>`
  html += `<div>Form<b>${x.form && x.form.length ? x.form.slice(-3).join('') : '-'}</b></div>`
  html += '</div><ul>'
  for (let f of teamFacts(code, g, st)) html += '<li>' + f + '</li>'
  if (media && media.fact) html += '<li>Team fun fact: ' + clean(media.fact) + '</li>'
  html += '</ul>'
  html += '</div>'
  return html
}

function headToHead(g) {
  let before = games.filter(x => x.played && x.key != g.key && ((x.a == g.a && x.b == g.b) || (x.a == g.b && x.b == g.a)))
  if (before.length == 0) return 'First meeting on record'
  let aWins = before.filter(x => x.winner == g.a).length
  return 'Head to head: ' + g.a + ' ' + aWins + '-' + (before.length - aWins) + ' ' + g.b
}

let fsRegion = null

function showFacts() {
  let season = currentSeason
  let st = getStats(season)
  if (!fsRegion) fsRegion = (seasons.find(x => x.id == season) || {}).region || 'NA'

  // game picker ("" = no game)
  if (currentGame && (!gamesByKey[currentGame] || gamesByKey[currentGame].season != season)) currentGame = ''
  $('game').innerHTML = '<option value="">No game picked</option>' + gameOptions(season, currentGame)
  $('game').value = currentGame || ''
  let g = gamesByKey[currentGame]

  // season picker (only seasons for the region thats picked)
  if (!recs) buildRecords()
  let pickedSeason = $('fs-season').value
  let labels = [...new Set(recs.games.concat(recs.seasons).filter(r => r.region == fsRegion).map(r => r.season))].sort((x, y) => seasonNumber(y) - seasonNumber(x))
  if (!labels.includes(pickedSeason)) pickedSeason = ''
  $('fs-season').innerHTML = '<option value="">All time</option>' + labels.map(l => `<option ${l == pickedSeason ? 'selected' : ''}>${clean(l)}</option>`).join('')
  for (let x of $('fs-region').querySelectorAll('button')) x.classList.toggle('on', x.dataset.region == fsRegion)

  // the game stuff
  $('game-part').classList.toggle('hidden', !g)
  if (g) {
    $('matchup').innerHTML = teamCard(g.a, g, st) + teamCard(g.b, g, st)
    let gameNotes = notesForGame(g)
    $('game-notes-count').textContent = gameNotes.length ? gameNotes.length + ' note' + (gameNotes.length == 1 ? '' : 's') : ''
    if (gameNotes.length) $('game-notes').innerHTML = gameNotes.map(n => noteHtml(n, n.series == currentGame)).join('')
    else $('game-notes').innerHTML = '<p class="grey">No notes for this game yet.</p>'
    showMatchupTable(g, st)
  }

  showFactsList()
}

// just the record lists (so typing in search doesnt redo everything)
function showFactsList() {
  showHighlights($('fs-search').value)
  $('fs-list').innerHTML = showRecordLists(fsRegion, $('fs-season').value, $('fs-search').value)
}

// the highlight stats. highlights.js is the starting copy, edits from the site get saved and win
// NA and EMEA have their own lists. saved data looks like { NA: [...groups], EMEA: [...groups] }
// (the very first version saved just one list, that counts as NA)
let savedHighlights = null // { data, note, updated_by_name, updated_at }
let editingHighlights = false
let hlDraft = null

function defaultHighlights(region) {
  if (region == 'EMEA') return window.PCMT_HIGHLIGHTS_EMEA || []
  return window.PCMT_HIGHLIGHTS || []
}

function getHighlights(region) {
  region = region || fsRegion || 'NA'
  let data = savedHighlights && savedHighlights.data
  if (Array.isArray(data)) return region == 'NA' ? data : defaultHighlights(region)
  if (data && data[region]) return data[region]
  return defaultHighlights(region)
}

function highlightNote(region) {
  if (region == 'EMEA') return window.PCMT_HIGHLIGHTS_EMEA_NOTE || ''
  return window.PCMT_HIGHLIGHTS_NOTE || ''
}

async function loadHighlights() {
  if (!isLive) { savedHighlights = readLocal('talent-test-highlights'); return }
  let rows = await db('/rest/v1/talent_highlights?select=*&id=eq.1') || []
  savedHighlights = rows[0] || null
}

async function saveHighlights(groups, change) {
  // keep the other region how it was
  let both = { NA: getHighlights('NA'), EMEA: getHighlights('EMEA') }
  both[fsRegion] = groups
  let row = { id: 1, data: both, note: '', last_change: (fsRegion + ': ' + change).slice(0, 1000), updated_by_name: me.name, updated_at: new Date().toISOString() }
  if (isLive) await db('/rest/v1/talent_highlights', 'POST', row, 'resolution=merge-duplicates')
  savedHighlights = row
  if (!isLive) {
    saveLocal('talent-test-highlights', row)
    testLog('edited', 'highlights', {}, change)
  }
}

// for the log, says what changed
function describeHighlightChanges(before, after) {
  let changes = []
  let oldNames = before.map(g => g.name)
  let newNames = after.map(g => g.name)
  for (let g of after) {
    let old = before.find(x => x.name == g.name)
    if (!old) { changes.push('added group "' + g.name + '" (' + g.items.length + ' lines)'); continue }
    let added = g.items.filter(t => !old.items.includes(t))
    let removed = old.items.filter(t => !g.items.includes(t))
    if (added.length || removed.length) {
      let bits = []
      for (let t of added) bits.push('+ ' + t)
      for (let t of removed) bits.push('- ' + t)
      changes.push('edited "' + g.name + '": ' + bits.join(' / '))
    }
  }
  for (let name of oldNames) if (!newNames.includes(name)) changes.push('removed group "' + name + '"')
  if (changes.length == 0 && oldNames.join() != newNames.join()) changes.push('moved groups around')
  return changes.length ? changes.join('; ') : 'no changes'
}

function showHighlightEditor() {
  let html = ''
  hlDraft.forEach((g, i) => {
    html += `<div class="hl-edit" data-g="${i}">`
    html += `<input data-gname value="${clean(g.name)}" placeholder="Group name"> <button data-remove-group="${i}">Remove group</button>`
    html += `<textarea data-gitems placeholder="One highlight per line">${clean(g.items.join('\n'))}</textarea>`
    html += '</div>'
  })
  html += '<p><button id="hl-add-group">Add group</button> <button id="hl-save"><b>Save</b></button> <button id="hl-cancel">Cancel</button> <span id="hl-msg"></span></p>'
  $('highlights').innerHTML = html
}

// copy whats typed into hlDraft
function readHlDraft() {
  let groups = []
  for (let box of $('highlights').querySelectorAll('.hl-edit')) {
    let name = box.querySelector('[data-gname]').value.trim()
    let items = box.querySelector('[data-gitems]').value.split('\n').map(t => t.trim()).filter(Boolean)
    groups.push({ name: name, items: items })
  }
  hlDraft = groups
}

// the search box filters these too
function showHighlights(search) {
  if (editingHighlights) {
    // dont wipe what someone is typing
    if (!$('highlights').querySelector('.hl-edit') && !$('highlights').querySelector('#hl-add-group')) showHighlightEditor()
    return
  }
  let words = simple(search).split(/\s+/).filter(Boolean)
  let note = highlightNote(fsRegion)
  $('hl-title').textContent = fsRegion + ' highlights'
  if (savedHighlights && savedHighlights.updated_by_name) note += (note ? ' - ' : '') + 'edited by ' + savedHighlights.updated_by_name + ', ' + timeAgo(Date.parse(savedHighlights.updated_at))
  $('hl-note').textContent = note
  let html = ''
  let groups = getHighlights()
  groups.forEach((sec, gi) => {
    let items = sec.items.filter(t => words.every(w => simple(t + ' ' + sec.name).includes(w)))
    let extra = hlNotes(fsRegion, sec.name).filter(n => words.every(w => simple(n.body + ' ' + sec.name).includes(w)))
    if (items.length == 0 && extra.length == 0 && words.length) return
    html += '<div class="hl"><h3>' + clean(sec.name) + '</h3><ul>'
    for (let t of items) html += '<li>' + highlight(t, words) + '</li>'
    for (let n of extra) html += talentLine(n, words)
    if (canTalent() && !words.length) html += `<li class="hl-add-line"><a href="#" data-hl-add="${gi}">+ add a note</a></li>`
    html += '</ul></div>'
  })
  // talent lines whose group got renamed or deleted by an admin
  let names = groups.map(g => g.name)
  let lost = notes.filter(n => String(n.series).startsWith('hl|' + fsRegion + '|') && !names.includes(String(n.series).split('|').slice(2).join('|')))
  lost = lost.filter(n => words.every(w => simple(n.body).includes(w)))
  if (lost.length) {
    html += '<div class="hl"><h3>Talent notes</h3><ul>'
    for (let n of lost) html += talentLine(n, words)
    html += '</ul></div>'
  }
  $('highlights').innerHTML = html || '<p class="grey">No highlights match that.</p>'
}

// ---------- talent notes on the highlights ----------
// talent can add their own lines under any highlights group, those show up yellow
// they're just normal notes with series = 'hl|NA|group name' so no new table needed

// yellow css (kept in here so this update is only js)
let hlStyle = document.createElement('style')
hlStyle.textContent = `
  #highlights li.talent-line { color: #f7d64a; }
  #highlights li.talent-line .small { color: #b59b2d; }
  html.light #highlights li.talent-line { color: #6b5500; background: #fff4b8; }
  html.light #highlights li.talent-line .small { color: #8a7420; }
  #highlights li.hl-add-line { list-style: none; margin-left: -18px; font-size: 13px; }
  #highlights .hl-add-form input { width: 70%; }
  #highlights li.talent-line .x { float: none; font-size: 11px; padding: 0 4px; margin-left: 4px; }
`
document.head.appendChild(hlStyle)

function hlKey(region, group) { return 'hl|' + region + '|' + group }

function hlNotes(region, group) {
  return notes.filter(n => n.series == hlKey(region, group)).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
}

function talentLine(n, words) {
  let html = `<li class="talent-line">${words && words.length ? highlight(n.body, words) : clean(n.body)} <span class="small">- ${clean(n.author_name || 'Talent')}</span>`
  if (canDelete(n)) html += `<button class="x" data-hl-del="${clean(n.id)}" title="Delete">X</button>`
  return html + '</li>'
}

$('highlights').addEventListener('click', async e => {
  if (editingHighlights) return
  let add = e.target.closest('[data-hl-add]')
  if (add) {
    e.preventDefault()
    let li = add.parentNode
    li.className = 'hl-add-line hl-add-form'
    li.innerHTML = `<input type="text" maxlength="300" placeholder="Your note" data-hl-group="${add.dataset.hlAdd}"> <button data-hl-save>Add</button> <button data-hl-cancel>Cancel</button>`
    li.querySelector('input').focus()
    return
  }
  if (e.target.closest('[data-hl-cancel]')) { showHighlights($('fs-search').value); return }
  if (e.target.closest('[data-hl-save]')) {
    saveHlLine(e.target.closest('li').querySelector('input'))
    return
  }
  let del = e.target.closest('[data-hl-del]')
  if (del) {
    try {
      await deleteNote(del.dataset.hlDel)
      showHighlights($('fs-search').value)
    } catch (err) {
      showMessage('Could not delete: ' + err.message)
    }
  }
})

// enter = save, esc = cancel
$('highlights').addEventListener('keydown', e => {
  if (!e.target.dataset || e.target.dataset.hlGroup == null) return
  if (e.key == 'Enter') saveHlLine(e.target)
  if (e.key == 'Escape') showHighlights($('fs-search').value)
})

async function saveHlLine(input) {
  let text = input.value.trim()
  if (!text) { input.focus(); return }
  let group = getHighlights()[parseInt(input.dataset.hlGroup)]
  if (!group) return
  input.disabled = true
  try {
    await addNote({ series: hlKey(fsRegion, group.name), event: currentSeason, kind: 'fact', body: text, teams: [], players: [] })
    showMessage('Added to ' + group.name + '.')
  } catch (err) {
    showMessage('Could not add it: ' + err.message)
  }
  showHighlights($('fs-search').value)
}

$('hl-edit').addEventListener('click', () => {
  if (editingHighlights) return
  editingHighlights = true
  hlDraft = JSON.parse(JSON.stringify(getHighlights()))
  showHighlightEditor()
})

$('highlights').addEventListener('click', async e => {
  if (!editingHighlights) return
  if (e.target.id == 'hl-add-group') {
    readHlDraft()
    hlDraft.push({ name: 'New group', items: [] })
    showHighlightEditor()
    let boxes = $('highlights').querySelectorAll('[data-gname]')
    boxes[boxes.length - 1].select()
    return
  }
  let rm = e.target.closest('[data-remove-group]')
  if (rm) {
    readHlDraft()
    hlDraft.splice(parseInt(rm.dataset.removeGroup), 1)
    showHighlightEditor()
    return
  }
  if (e.target.id == 'hl-cancel') {
    editingHighlights = false
    hlDraft = null
    showHighlights($('fs-search').value)
    return
  }
  if (e.target.closest('#hl-save')) {
    readHlDraft()
    let groups = hlDraft.filter(g => g.name || g.items.length).map(g => ({ name: g.name || 'Untitled', items: g.items }))
    let change = describeHighlightChanges(getHighlights(), groups)
    try {
      await saveHighlights(groups, change)
      editingHighlights = false
      hlDraft = null
      showMessage('Highlights saved.')
      showHighlights($('fs-search').value)
    } catch (err) {
      $('hl-msg').className = 'error'
      $('hl-msg').textContent = 'Could not save: ' + err.message
    }
  }
})

// elementId = which table to fill (Stats page or Game Day page)
function showMatchupTable(g, st, elementId) {
  elementId = elementId || 'matchup-table'
  if (!g) { $(elementId).innerHTML = ''; return }

  let list = Object.values(st.P).filter(p => p.team == g.a || p.team == g.b)
  // add roster players who haven't played yet
  for (let code of [g.a, g.b]) {
    for (let id in players) {
      if (players[id].team == code && !st.P[id] && onCurrentRoster(id, g)) {
        list.push({ id: id, name: players[id].name, role: players[id].role, team: code, none: true })
      }
    }
  }
  list.sort((x, y) => (x.team == g.a ? 0 : 1) - (y.team == g.a ? 0 : 1) || (x.none ? 1 : 0) - (y.none ? 1 : 0) || (y.RT || 0) - (x.RT || 0))

  // highlight the best in each column
  let best = {}
  for (let k of ['RT', 'ACS', 'KD', 'KAST', 'ADR', 'FKm']) {
    for (let p of list) {
      if (!p.none && (best[k] == null || p[k] > best[k])) best[k] = p[k]
    }
  }
  function cell(p, key, text) {
    if (p.none) return '<td class="num">-</td>'
    return `<td class="num ${p[key] == best[key] ? 'green' : ''}">${text}</td>`
  }

  let html = '<thead><tr><th>Player</th><th>Team</th><th>Role</th><th class="num">Maps</th><th class="num">Rating</th><th class="num">ACS</th><th class="num">K/D</th><th class="num">KAST</th><th class="num">ADR</th><th class="num">FK / map</th><th>Best map</th><th>Say it</th></tr></thead><tbody>'
  for (let p of list) {
    let media = mediaPlayer(p.name, p.team)
    html += `<tr class="clickable" data-player="${clean(p.id)}">`
    html += `<td class="bold">${clean(p.name)}${p.sub ? ' <span class="tag">sub</span>' : ''}${media && media.igl ? ' <span class="tag fact">IGL</span>' : ''}</td>`
    html += `<td>${teamTag(p.team, g.season)}</td>`
    html += `<td class="grey">${clean(p.role || '')}</td>`
    html += `<td class="num">${p.none ? 0 : p.maps}</td>`
    html += cell(p, 'RT', twoDecimals(p.RT))
    html += cell(p, 'ACS', noDecimals(p.ACS))
    html += cell(p, 'KD', twoDecimals(p.KD))
    html += cell(p, 'KAST', noDecimals(p.KAST) + '%')
    html += cell(p, 'ADR', noDecimals(p.ADR))
    html += cell(p, 'FKm', oneDecimal(p.FKm))
    html += `<td>${p.bestMap ? p.bestMap.k + ' on ' + clean(p.bestMap.map) : '-'}</td>`
    html += `<td>${media && media.say ? clean(media.say) : ''}</td>`
    html += '</tr>'
  }
  html += '</tbody>'
  $(elementId).innerHTML = html
}

function showRecords(st, elementId) {
  let records = []
  // adds "NA S3" etc on all-time records
  function when(g) { return st.allTime ? ' - ' + seasonShort(g.season) : '' }

  let mostKills = null
  for (let x of st.mapRows) {
    for (let id in (x.m.k || {})) {
      if (!mostKills || x.m.k[id] > mostKills.k) mostKills = { k: x.m.k[id], id: id, x: x }
    }
  }
  if (mostKills) {
    let g = mostKills.x.g
    let tm = g.side[mostKills.id]
    records.push(['Most kills on a map', mostKills.k, playerName(mostKills.id) + ' (' + tm + ') on ' + mostKills.x.m.map + ' vs ' + (tm == g.a ? g.b : g.a) + when(g)])
  }

  function best(key) {
    return st.rows.slice().sort((a, b) => b[key] - a[key])[0]
  }
  let acs = best('ACS')
  if (acs) records.push(['Best series ACS', acs.ACS, playerName(acs.id) + ' (' + acs.team + ') vs ' + acs.opp + ', ' + acs.maps + ' maps' + when(acs.g)])
  let rt = best('RT')
  if (rt) records.push(['Best series rating', twoDecimals(rt.RT), playerName(rt.id) + ' (' + rt.team + ') vs ' + rt.opp + when(rt.g)])
  let fk = best('FK')
  if (fk) records.push(['Most first kills in a series', fk.FK, playerName(fk.id) + ' (' + fk.team + ') vs ' + fk.opp + when(fk.g)])

  let stomp = st.mapRows.slice().sort((x, y) => Math.abs(y.m.a - y.m.b) - Math.abs(x.m.a - x.m.b))[0]
  if (stomp) {
    let aWon = stomp.m.a > stomp.m.b
    records.push(['Biggest map win', Math.max(stomp.m.a, stomp.m.b) + '-' + Math.min(stomp.m.a, stomp.m.b),
      (aWon ? stomp.g.a : stomp.g.b) + ' over ' + (aWon ? stomp.g.b : stomp.g.a) + ' on ' + stomp.m.map + when(stomp.g)])
  }
  let longest = st.mapRows.slice().sort((x, y) => (y.m.a + y.m.b) - (x.m.a + x.m.b))[0]
  if (longest && longest.m.a + longest.m.b > 24) {
    records.push(['Longest map', longest.m.a + '-' + longest.m.b, longest.g.a + ' vs ' + longest.g.b + ' on ' + longest.m.map + ' (' + (longest.m.a + longest.m.b) + ' rounds)' + when(longest.g)])
  }
  let mapCount = {}
  for (let x of st.mapRows) mapCount[x.m.map] = (mapCount[x.m.map] || 0) + 1
  let popular = Object.keys(mapCount).sort((x, y) => mapCount[y] - mapCount[x])
  if (popular.length) records.push(['Most played map', popular[0], mapCount[popular[0]] + ' of ' + st.mapRows.length + ' maps'])

  if (st.allTime) {
    let list = [...new Set(st.played.map(g => g.season))].map(seasonShort).sort()
    $('alltime-seasons').textContent = list.join(', ')
  }

  if (records.length == 0) {
    $(elementId).innerHTML = '<p class="grey">Records fill in once results are in.</p>'
    return
  }
  $(elementId).innerHTML = records.map(r => `<div class="record">${clean(r[0])}<b>${clean(r[1])}</b><span class="small">${clean(r[2])}</span></div>`).join('')
}

function showLeaders(st) {
  let all = Object.values(st.P)
  let most = 0
  for (let p of all) most = Math.max(most, p.maps)
  let min = Math.max(1, Math.min(4, Math.floor(most / 2)))
  $('leaders-min').textContent = 'Minimum ' + min + ' map' + (min == 1 ? '' : 's')
  let enough = all.filter(p => p.maps >= min)

  let lists = [
    ['Rating', 'RT', twoDecimals, false],
    ['ACS', 'ACS', noDecimals, false],
    ['K/D', 'KD', twoDecimals, false],
    ['KAST', 'KAST', n => noDecimals(n) + '%', false],
    ['ADR', 'ADR', noDecimals, false],
    ['First kills per map', 'FKm', oneDecimal, false],
    ['Kills', 'K', noDecimals, true],
    ['Assists', 'A', noDecimals, true]
  ]
  let html = ''
  for (let [title, key, format, everyone] of lists) {
    let top5 = (everyone ? all : enough).slice().sort((a, b) => b[key] - a[key]).slice(0, 5)
    html += `<div><h3>${title}</h3><ol>`
    for (let p of top5) html += `<li data-player="${clean(p.id)}">${teamTag(p.team, st.season)} ${clean(p.name)} <span class="val">${format(p[key])}</span></li>`
    html += '</ol></div>'
  }
  $('leaders').innerHTML = html
}

function showStandings(st) {
  $('standings-season').textContent = seasonName(st.season)
  let groups = {}
  for (let code in st.T) {
    let g = st.T[code].stage || 'Season'
    if (!groups[g]) groups[g] = []
    groups[g].push(st.T[code])
  }
  let names = Object.keys(groups).sort()
  if (names.length == 0) { $('standings').innerHTML = '<p class="grey">No games yet.</p>'; return }

  let html = ''
  for (let name of names) {
    let list = groups[name].sort((a, b) => (b.sw - b.sl) - (a.sw - a.sl) || b.sw - a.sw || (b.mw - b.ml) - (a.mw - a.ml) || b.rd - a.rd)
    html += `<div class="table-wrap"><table><thead><tr><th>${clean(name)}</th><th class="num">Series</th><th class="num">Maps</th><th class="num">RD</th><th class="num">Streak</th></tr></thead><tbody>`
    for (let t of list) {
      html += `<tr><td>${teamTag(t.code, st.season, true)}</td><td class="num">${t.sw}-${t.sl}</td><td class="num">${t.mw}-${t.ml}</td>`
      html += `<td class="num ${t.rd > 0 ? 'green' : t.rd < 0 ? 'red' : ''}">${plusMinus(t.rd)}</td><td class="num">${t.streak || '-'}</td></tr>`
    }
    html += '</tbody></table></div>'
  }
  $('standings').innerHTML = html
}

function showAllNotes() {
  let list = sortNotes(notesForSeason(currentSeason).filter(n => !noteFilter || n.kind == noteFilter))
  if (list.length == 0) {
    $('all-notes').innerHTML = '<p class="grey">No notes yet for ' + clean(seasonName(currentSeason)) + '.</p>'
    return
  }
  $('all-notes').innerHTML = list.slice(0, 200).map(n => noteHtml(n)).join('')
}


// ---------- VODS ----------

function showVods() {
  let season = currentSeason
  let search = simple($('vod-search').value).trim()
  let list = seasonGames(season).slice().reverse()
  let played = list.filter(g => g.played)
  let upcoming = list.filter(g => !g.played).reverse()

  let show
  if (vodShow == 'upcoming') show = upcoming
  else if (vodShow == 'missing') show = played.filter(g => !vods[g.key])
  else show = upcoming.filter(g => g.start > Date.now() - 6 * 3600000).concat(played)

  if (search) {
    show = show.filter(g => {
      let text = [g.a, g.b, team(g.a, season).name, team(g.b, season).name, g.stage]
      for (let m of g.maps) text.push(m.map)
      for (let n of notes) if (n.series == g.key) text.push(n.body)
      for (let c of clips) if (c.series == g.key) text.push(c.title, c.player || '')
      return simple(text.join(' ')).includes(search)
    })
  }

  let html = ''
  let lastDay = ''
  for (let g of show) {
    let day = g.played ? easternTime(g.start, { weekday: 'long', month: 'long', day: 'numeric' }) : 'Upcoming'
    if (day != lastDay) {
      html += '<h3 class="day">' + clean(day) + '</h3>'
      lastDay = day
    }
    html += gameBox(g)
  }
  if (!html) html = '<p class="grey">' + (vodShow == 'missing' ? 'Every played game has a VOD link.' : 'No games match.') + '</p>'
  $('vod-list').innerHTML = html
}

function gameBox(g) {
  let gameNotes = sortNotes(notes.filter(n => n.series == g.key))
  let gameClips = clips.filter(c => c.series == g.key)
  let vod = vods[g.key]
  let key = clean(g.key)

  let who = Object.keys(g.stats).map(id => ({ name: playerName(id), team: g.side[id] }))
  who.sort((a, b) => a.team < b.team ? -1 : a.team > b.team ? 1 : a.name.localeCompare(b.name))
  let mvp = null
  for (let id in g.stats) if (!mvp || g.stats[id][7] > g.stats[mvp][7]) mvp = id

  let html = `<details class="game" data-key="${key}" ${openGames[g.key] ? 'open' : ''}><summary>`
  html += `<span class="grey">${clean(shortDate(g.start))}</span> &nbsp; `
  html += teamTag(g.a, g.season) + `<span class="score">${g.played ? g.score[0] + ' - ' + g.score[1] : 'vs'}</span>` + teamTag(g.b, g.season)
  html += ` &nbsp; <span class="grey">${clean(g.stage)}${g.bo ? ' - Bo' + g.bo : ''}</span>`
  html += '<span class="flags">'
  if (vod) html += '<span class="tag say">VOD</span> '
  else if (g.played) html += '<span class="tag prod">No VOD</span> '
  if (gameNotes.length) html += `<span class="tag fact">${gameNotes.length} note${gameNotes.length == 1 ? '' : 's'}</span>`
  html += '</span></summary>'

  html += '<div class="game-body"><div>'
  if (g.played) {
    html += '<div>'
    for (let m of g.maps) html += `<span class="map-score">${clean(m.map)} <b>${m.a}-${m.b}</b></span>`
    html += '</div>'
  }

  html += '<h4>Broadcast VOD</h4>'
  if (canAdmin()) {
    html += `<form data-vod-form="${key}"><input type="url" name="url" placeholder="https://youtube.com/watch?v=... (add &t=1h2m for a start time)" value="${clean(vod || '')}"><button type="submit">Save</button>`
    if (goodLink(vod)) html += ` <a href="${clean(goodLink(vod))}" target="_blank" rel="noopener">Open</a>`
    html += '</form>'
  } else {
    html += goodLink(vod) ? `<p><a href="${clean(goodLink(vod))}" target="_blank" rel="noopener">Open VOD</a></p>` : '<p class="small">No VOD yet.</p>'
  }

  html += '</div><div><h4>Game notes</h4>'
  if (canTalent()) {
  html += `<form data-note-form="${key}"><textarea name="body" maxlength="1000" placeholder="Note for this game (also shows on the Notes page)"></textarea>`
  html += '<select name="kind">'
  for (let k of ['fact', 'story']) html += `<option value="${k}">${NOTE_KINDS[k]}</option>`
  html += '</select><button type="submit">Add note</button></form>'
  }
  if (gameNotes.length) html += gameNotes.map(n => noteHtml(n, true)).join('')
  else html += '<p class="small">No notes for this game yet.</p>'
  html += '</div></div></details>'
  return html
}


// ---------- DATABASE ----------

const DB_COLUMNS = {
  players: [['name', 'Player'], ['team', 'Team'], ['role', 'Role'], ['series', 'Series', 1], ['maps', 'Maps', 1], ['K', 'K', 1], ['D', 'D', 1], ['A', 'A', 1],
    ['PM', '+/-', 1], ['KD', 'K/D', 1], ['ACS', 'ACS', 1], ['ADR', 'ADR', 1], ['KAST', 'KAST', 1], ['FK', 'FK', 1], ['RT', 'Rating', 1]],
  series: [['start', 'Date'], ['match', 'Series'], ['score', 'Score', 1], ['maps', 'Maps'], ['stage', 'Stage'], ['mvp', 'Top rating'], ['vod', 'VOD']],
  maps: [['start', 'Date'], ['map', 'Map'], ['match', 'Teams'], ['result', 'Score', 1], ['rounds', 'Rounds', 1], ['top', 'Most kills'], ['k', 'Kills', 1]]
}

function showDatabase() {
  let season = currentSeason
  let st = getStats(season)

  // leaders / standings / records arent tables
  let extra = ['leaders', 'standings', 'records'].includes(dbView)
  $('db-table-wrap').classList.toggle('hidden', extra)
  $('db-leaders').classList.toggle('hidden', dbView != 'leaders')
  $('db-standings').classList.toggle('hidden', dbView != 'standings')
  $('db-records').classList.toggle('hidden', dbView != 'records')
  if (extra) {
    $('player-box').classList.add('hidden')
    if (dbView == 'leaders') showLeaders(st)
    if (dbView == 'standings') showStandings(st)
    if (dbView == 'records') {
      showRecords(st, 'season-records')
      let region = (seasons.find(s => s.id == season) || {}).region
      showRecords(getStats('*' + region), 'alltime-records')
    }
    return
  }
  let search = simple($('db-search').value).trim()
  let pickedTeam = $('db-team').value
  let minMaps = parseInt($('db-min').value) || 0

  let teamOptions = '<option value="">All teams</option>'
  for (let code of Object.keys(st.T).sort()) {
    teamOptions += `<option value="${clean(code)}" ${code == pickedTeam ? 'selected' : ''}>${clean(code + ' - ' + team(code, season).name)}</option>`
  }
  $('db-team').innerHTML = teamOptions
  $('db-min').disabled = dbView != 'players'

  let rows
  if (dbView == 'players') {
    rows = Object.values(st.P).filter(p => {
      if (p.maps < minMaps) return false
      if (pickedTeam && !p.teams[pickedTeam]) return false
      if (search && !simple(p.name + ' ' + p.team + ' ' + team(p.team, season).name + ' ' + p.role).includes(search)) return false
      return true
    })
  } else if (dbView == 'series') {
    rows = st.played.filter(g => {
      if (pickedTeam && g.a != pickedTeam && g.b != pickedTeam) return false
      if (search && !simple(g.a + ' ' + g.b + ' ' + team(g.a, season).name + ' ' + team(g.b, season).name + ' ' + g.maps.map(m => m.map).join(' ')).includes(search)) return false
      return true
    }).map(g => {
      let mvp = null
      for (let id in g.stats) if (!mvp || g.stats[id][7] > g.stats[mvp][7]) mvp = id
      return { g: g, start: g.start, match: g.a + ' ' + g.b, score: g.score[0] - g.score[1], maps: g.maps.length, stage: g.stage, mvp: mvp ? playerName(mvp) : '', mvpId: mvp, vod: vods[g.key] ? 1 : 0 }
    })
  } else {
    rows = st.mapRows.filter(x => {
      if (pickedTeam && x.g.a != pickedTeam && x.g.b != pickedTeam) return false
      if (search && !simple(x.m.map + ' ' + x.g.a + ' ' + x.g.b + ' ' + (x.top ? playerName(x.top) : '')).includes(search)) return false
      return true
    }).map(x => ({ x: x, start: x.g.start, map: x.m.map, match: x.g.a + ' ' + x.g.b, result: x.m.a - x.m.b, rounds: x.m.a + x.m.b, top: x.top ? playerName(x.top) : '', k: x.top ? x.m.k[x.top] : 0 }))
  }

  // sort
  let [sortKey, sortDir] = dbSort[dbView]
  rows.sort((a, b) => {
    let x = a[sortKey], y = b[sortKey]
    if (typeof x == 'string' || typeof y == 'string') return sortDir * String(x).localeCompare(String(y))
    return sortDir * ((x || 0) - (y || 0))
  })

  let html = '<thead><tr>'
  for (let [key, label, isNum] of DB_COLUMNS[dbView]) {
    let arrow = sortKey == key ? (sortDir > 0 ? ' ^' : ' v') : ''
    html += `<th class="sortable ${isNum ? 'num' : ''}" data-sort="${key}">${label}${arrow}</th>`
  }
  html += '</tr></thead><tbody>'

  if (dbView == 'players') {
    for (let p of rows) {
      html += `<tr class="clickable ${selectedPlayer == p.id ? 'selected' : ''}" data-player="${clean(p.id)}">`
      html += `<td class="bold">${clean(p.name)}${p.sub ? ' <span class="tag">sub</span>' : ''}</td><td>${teamTag(p.team, season)}</td><td class="grey">${clean(p.role)}</td>`
      html += `<td class="num">${p.series}</td><td class="num">${p.maps}</td><td class="num">${p.K}</td><td class="num">${p.D}</td><td class="num">${p.A}</td>`
      html += `<td class="num ${p.PM > 0 ? 'green' : p.PM < 0 ? 'red' : ''}">${plusMinus(p.PM)}</td>`
      html += `<td class="num">${twoDecimals(p.KD)}</td><td class="num">${noDecimals(p.ACS)}</td><td class="num">${noDecimals(p.ADR)}</td><td class="num">${noDecimals(p.KAST)}%</td>`
      html += `<td class="num">${p.FK}</td><td class="num bold">${twoDecimals(p.RT)}</td></tr>`
    }
  } else if (dbView == 'series') {
    for (let r of rows) {
      let g = r.g
      html += `<tr class="clickable" data-open-game="${clean(g.key)}"><td>${clean(shortDate(g.start))}</td><td>${teamTag(g.a, season)} vs ${teamTag(g.b, season)}</td>`
      html += `<td class="num bold">${g.score[0]}-${g.score[1]}</td><td>${clean(g.maps.map(m => m.map + ' ' + m.a + '-' + m.b).join(', '))}</td><td>${clean(g.stage)}</td>`
      html += `<td>${clean(r.mvp)}${r.mvpId ? ' <span class="small">' + twoDecimals(g.stats[r.mvpId][7]) + '</span>' : ''}</td>`
      html += `<td>${r.vod ? '<span class="tag say">VOD</span>' : '<span class="tag">none</span>'}</td></tr>`
    }
  } else {
    for (let r of rows) {
      let x = r.x
      html += `<tr class="clickable" data-open-game="${clean(x.g.key)}"><td>${clean(shortDate(x.g.start))}</td><td class="bold">${clean(x.m.map)}</td>`
      html += `<td>${teamTag(x.g.a, season)} vs ${teamTag(x.g.b, season)}</td><td class="num">${x.m.a}-${x.m.b}</td><td class="num">${r.rounds}</td>`
      html += `<td>${clean(r.top)}</td><td class="num">${r.k || '-'}</td></tr>`
    }
  }
  if (rows.length == 0) html += `<tr><td colspan="${DB_COLUMNS[dbView].length}" class="grey">Nothing matches.</td></tr>`
  html += '</tbody>'
  $('db-table').innerHTML = html

  showPlayerBox()
}

function showPlayerBox() {
  let p = selectedPlayer && getStats(currentSeason).P[selectedPlayer]
  if (!p || dbView != 'players') {
    $('player-box').classList.add('hidden')
    return
  }
  let season = currentSeason
  let media = mediaPlayer(p.name, p.team)
  let playerNotes = sortNotes(notes.filter(n => (n.players || []).includes(p.id)))

  let html = `<div class="box-title"><h2>${clean(p.name)} - ${clean(team(p.team, season).name)}</h2>`
  html += `<button data-note-player="${clean(p.id)}">Add a note</button> <button id="close-player">Close</button></div>`
  html += '<ul>'
  if (media) {
    if (media.say) html += `<li>Say it: <b>${clean(media.say)}</b></li>`
    if (media.pronouns) html += `<li>Pronouns: ${clean(media.pronouns)}</li>`
    if (media.role) html += `<li>Role: ${clean(media.role)}${media.igl ? ' (IGL)' : ''}</li>`
    for (let f of media.facts) html += `<li>${clean(f)}</li>`
  }
  if (p.bestMap) html += `<li>Best map: <b>${p.bestMap.k} kills</b> on ${clean(p.bestMap.map)} vs ${clean(p.bestMap.opp)}</li>`
  if (p.bestGame) html += `<li>Best series: <b>${p.bestGame.ACS} ACS</b> vs ${clean(p.bestGame.opp)} (${p.bestGame.K}/${p.bestGame.D}/${p.bestGame.A})</li>`
  html += '</ul>'

  html += '<div class="table-wrap"><table><thead><tr><th>Date</th><th>Opponent</th><th>Result</th><th>Map kills</th><th class="num">K/D/A</th><th class="num">ACS</th><th class="num">KAST</th><th class="num">ADR</th><th class="num">FK</th><th class="num">Rating</th></tr></thead><tbody>'
  for (let r of p.rows.slice().reverse()) {
    let sc = r.team == r.g.a ? r.g.score : [r.g.score[1], r.g.score[0]]
    html += `<tr><td>${clean(shortDate(r.g.start))}</td><td>${teamTag(r.opp, season)}</td>`
    html += `<td class="${r.won ? 'green' : 'red'}">${r.won ? 'W' : 'L'} ${sc[0]}-${sc[1]}</td>`
    html += `<td>${clean(r.mapKills.map(x => x.map + ' ' + (x.k == null ? '?' : x.k)).join(', '))}</td>`
    html += `<td class="num">${r.K}/${r.D}/${r.A}</td><td class="num">${r.ACS}</td><td class="num">${r.KAST}%</td><td class="num">${noDecimals(r.ADR)}</td><td class="num">${r.FK}</td><td class="num bold">${twoDecimals(r.RT)}</td></tr>`
  }
  html += '</tbody></table></div>'
  if (playerNotes.length) html += '<h3 style="margin-top:10px">Notes</h3>' + playerNotes.map(n => noteHtml(n)).join('')

  $('player-box').innerHTML = html
  $('player-box').classList.remove('hidden')
}


// ---------- TEAMS (media sheets) ----------

// highlights search words
function highlight(text, words) {
  text = String(text || '')
  if (words.length == 0) return clean(text)
  let low = simple(text)
  if (low.length != text.length) return clean(text)
  let marked = []
  for (let w of words) {
    let i = low.indexOf(w)
    while (i != -1) {
      for (let k = i; k < i + w.length; k++) marked[k] = true
      i = low.indexOf(w, i + 1)
    }
  }
  let out = ''
  let open = false
  for (let i = 0; i < text.length; i++) {
    if (marked[i] && !open) { out += '<mark>'; open = true }
    if (!marked[i] && open) { out += '</mark>'; open = false }
    out += clean(text[i])
  }
  if (open) out += '</mark>'
  return out
}

// latest season for NA or EMEA
function regionSeason(region) {
  let s = seasons.find(x => x.region == region && x.played) || seasons.find(x => x.region == region)
  return s ? s.id : null
}

function showTeams() {
  let season = regionSeason(teamsRegion)
  let st = season ? getStats(season) : null
  let words = simple($('team-search').value).split(/\s+/).filter(Boolean)
  let mediaTeams = allSheets().filter(t => t.region == teamsRegion)

  // the editor (save whatever was typed first so a redraw doesnt wipe it)
  if (editingSheet && $('sheet-editor').innerHTML) readDraft()
  showSheetEditor()

  let roleHtml = ''
  for (let r of ['Duelist', 'Initiator', 'Controller', 'Sentinel', 'Flex', 'IGL', 'Sub']) {
    roleHtml += `<button data-role="${r}" class="${teamsRoles.includes(r) ? 'on' : ''}">${r}</button>`
  }
  // role filter buttons got taken out
  // $('role-filter').innerHTML = roleHtml

  let teamHtml = `<button data-team="" class="${teamsPicked.length == 0 ? 'on' : ''}">All teams</button>`
  for (let t of mediaTeams) {
    teamHtml += `<button data-team="${clean(t.code)}" class="${teamsPicked.includes(t.code) ? 'on' : ''}">${clean(t.tag || t.code || t.name)}</button>`
  }
  $('team-filter').innerHTML = teamHtml

  let html = '<thead><tr><th>Riot ID</th><th>Name</th><th>Say it</th><th>Spectra name</th><th>Pronouns</th><th>Role</th><th>IGL</th><th>Fun facts</th></tr></thead><tbody>'
  let playerCount = 0
  let teamCount = 0

  for (let t of mediaTeams) {
    if (teamsPicked.length && !teamsPicked.includes(t.code)) continue
    let teamText = simple([t.name, t.tag, t.code, t.coach, t.fav, t.fact].join(' '))

    let list = t.players.filter(p => {
      if (teamsRoles.length) {
        let tags = [p[4]]
        if (p[5]) tags.push('IGL')
        if (p[7]) tags.push('Sub')
        if (!teamsRoles.every(r => tags.includes(r))) return false
      }
      let text = simple([p[8] || '', p[0], p[1], p[2], p[3], p[4], p[5] ? 'igl' : '', p[7] ? 'sub' : ''].concat(p[6] || []).join(' '))
      return words.every(w => text.includes(w) || teamText.includes(w))
    })
    if (list.length == 0) continue
    teamCount++
    playerCount += list.length

    let tm = team(t.code, season)
    let infoMatch = words.length && words.some(w => simple([t.coach, t.fav, t.fact].join(' ')).includes(w))
    let open = teamsOpen[t.code] || infoMatch

    html += `<tr class="team-row" data-toggle="${clean(t.code)}"><td colspan="8" style="border-left:4px solid ${clean(tm.color)}">`
    html += (open ? '[-] ' : '[+] ')
    if (tm.logo) html += `<img src="${clean(tm.logo)}" alt="" style="width:18px;height:18px;vertical-align:middle;object-fit:contain" onerror="this.style.display='none'"> `
    html += highlight(t.name, words) + (t.tag ? ' (' + highlight(t.tag, words) + ')' : '')
    if (sheetEdits[t.code]) html += ` <span class="small">(edited by ${clean(sheetEdits[t.code].updated_by_name)}, ${clean(timeAgo(Date.parse(sheetEdits[t.code].updated_at)))})</span>`
    html += `<button class="edit-sheet admin-only" data-edit-sheet="${clean(t.code)}">Edit</button>`
    html += '</td></tr>'

    if (open) {
      for (let [label, value] of [['Coach', t.coach], ['Favorite Plat Chat member', t.fav], ['Team fun fact', t.fact]]) {
        html += `<tr><td colspan="2" class="grey">${label}</td><td colspan="6">${value ? highlight(value, words) : '-'}</td></tr>`
      }
    }
    for (let p of list) {
      html += '<tr>'
      html += `<td>${highlight(p[8] || '', words)}</td>`
      html += `<td class="bold">${highlight(p[0], words)}${p[7] ? ' <span class="tag">sub</span>' : ''}</td>`
      html += `<td>${highlight(p[1], words)}</td><td>${highlight(p[2], words)}</td><td>${highlight(p[3], words)}</td><td>${highlight(p[4], words)}</td>`
      html += `<td>${p[5] ? 'IGL' : ''}</td>`
      html += '<td>'
      if (p[6] && p[6].length) html += '<ul>' + p[6].map(f => '<li>' + highlight(f, words) + '</li>').join('') + '</ul>'
      html += '</td></tr>'
    }
  }

  // teams in the season that dont have a media sheet yet
  if (st && teamsPicked.length == 0 && teamsRoles.length == 0) {
    let hasSheet = {}
    for (let t of allSheets()) hasSheet[t.code] = true
    for (let code of Object.keys(st.T).sort()) {
      if (hasSheet[code]) continue
      let list = Object.values(st.P).filter(p => p.team == code && !p.sub)
      if (list.length == 0) {
        list = Object.keys(players).filter(id => players[id].team == code && /-s\d+$/.test(id)).map(id => ({ name: players[id].name, role: players[id].role }))
      }
      list = list.filter(p => words.every(w => simple(p.name + ' ' + code + ' ' + team(code, season).name).includes(w)))
      if (list.length == 0) continue
      teamCount++
      playerCount += list.length
      html += `<tr class="team-row"><td colspan="8" style="border-left:4px solid ${clean(team(code, season).color)}">${teamTag(code, season, true)} <span class="small">No media sheet yet</span><button class="edit-sheet admin-only" data-new-sheet="${clean(code)}">Make a sheet</button></td></tr>`
      for (let p of list) html += `<tr><td></td><td class="bold">${highlight(p.name, words)}</td><td></td><td></td><td></td><td class="grey">${clean(p.role || '')}</td><td></td><td></td></tr>`
    }
  }

  if (teamCount == 0) html += '<tr><td colspan="8" class="grey">No matches. Try a different search.</td></tr>'
  html += '</tbody>'
  $('teams-table').innerHTML = html
  $('teams-count').textContent = playerCount + ' players, ' + teamCount + ' teams' 
}


// ---------- EDITING TEAM SHEETS ----------

const ROLES = ['', 'Duelist', 'Initiator', 'Controller', 'Sentinel', 'Flex']

function startEditing(code, isNew) {
  let sheet = mediaTeam(code)
  if (sheet) {
    sheetDraft = JSON.parse(JSON.stringify(sheet))
  } else {
    // new sheet. fill in the roster from the season if we know the team
    let season = regionSeason(teamsRegion)
    let names = []
    if (code && season) {
      let st = getStats(season)
      names = Object.values(st.P).filter(p => p.team == code && !p.sub).map(p => [p.name, '', '', '', '', false, [], false, ''])
    }
    sheetDraft = { region: teamsRegion, code: code || '', name: code && season ? team(code, season).name : '', tag: '', color: '#c9daf8', coach: '', fav: '', fact: '', players: names, isNew: true }
    if (sheetDraft.players.length == 0) sheetDraft.players.push(['', '', '', '', '', false, [], false, ''])
  }
  editingSheet = code || '(new)'
  showSheetEditor()
  $('sheet-editor').scrollIntoView()
}

function showSheetEditor() {
  if (!editingSheet || !sheetDraft) {
    $('sheet-editor').innerHTML = ''
    return
  }
  let d = sheetDraft
  let html = '<div class="box"><div class="box-title"><h2>' + (d.isNew ? 'New team sheet' : 'Editing: ' + clean(d.name)) + '</h2></div>'
  html += '<div class="fields">'
  html += `<label>Team code</label><input data-f="code" value="${clean(d.code)}" ${d.isNew ? '' : 'readonly'} placeholder="same code as on PCMT.gg, e.g. DEI">`
  html += `<label>Region</label><select data-f="region"><option ${d.region == 'NA' ? 'selected' : ''}>NA</option><option ${d.region == 'EMEA' ? 'selected' : ''}>EMEA</option></select>`
  html += `<label>Team name</label><input data-f="name" value="${clean(d.name)}">`
  html += `<label>Tag</label><input data-f="tag" value="${clean(d.tag)}">`
  html += `<label>Coach</label><input data-f="coach" value="${clean(d.coach)}">`
  html += `<label>Favorite Plat Chat member</label><input data-f="fav" value="${clean(d.fav)}">`
  html += `<label>Team fun fact</label><textarea data-f="fact">${clean(d.fact)}</textarea>`
  html += '</div>'

  html += '<div class="table-wrap"><table><thead><tr><th>Riot ID</th><th>Name</th><th>Say it</th><th>Spectra name</th><th>Pronouns</th><th>Role</th><th>IGL</th><th>Sub</th><th>Fun facts (one per line)</th><th></th></tr></thead><tbody>'
  d.players.forEach((p, i) => {
    html += `<tr data-p="${i}">`
    html += `<td><input data-pf="8" value="${clean(p[8] || '')}" placeholder="name#tag"></td>`
    html += `<td><input data-pf="0" value="${clean(p[0])}"></td>`
    html += `<td><input data-pf="1" value="${clean(p[1])}"></td>`
    html += `<td><input data-pf="2" value="${clean(p[2])}"></td>`
    html += `<td><input data-pf="3" value="${clean(p[3])}"></td>`
    html += '<td><select data-pf="4">' + ROLES.map(r => `<option ${p[4] == r ? 'selected' : ''}>${r}</option>`).join('') + '</select></td>'
    html += `<td><input type="checkbox" data-pf="5" ${p[5] ? 'checked' : ''}></td>`
    html += `<td><input type="checkbox" data-pf="7" ${p[7] ? 'checked' : ''}></td>`
    html += `<td><textarea data-pf="6">${clean((p[6] || []).join('\n'))}</textarea></td>`
    html += `<td><button data-remove-player="${i}">Remove</button></td>`
    html += '</tr>'
  })
  html += '</tbody></table></div>'
  html += '<div class="buttons"><button id="sheet-add-player">Add player</button> <button id="sheet-save"><b>Save</b></button> <button id="sheet-cancel">Cancel</button>'
  if (!d.isNew) html += ' <button id="sheet-delete" style="float:right">Delete team sheet</button>'
  html += ' <span id="sheet-msg"></span></div></div>'
  $('sheet-editor').innerHTML = html
}

// copy whats typed in the editor back into sheetDraft
function readDraft() {
  let box = $('sheet-editor')
  for (let input of box.querySelectorAll('[data-f]')) sheetDraft[input.dataset.f] = input.value.trim()
  sheetDraft.code = sheetDraft.code.toUpperCase() == sheetDraft.code ? sheetDraft.code : sheetDraft.code // leave the case alone
  let newPlayers = []
  for (let row of box.querySelectorAll('tr[data-p]')) {
    let p = []
    for (let input of row.querySelectorAll('[data-pf]')) {
      let i = parseInt(input.dataset.pf)
      if (input.type == 'checkbox') p[i] = input.checked
      else if (i == 6) p[i] = input.value.split('\n').map(x => x.trim()).filter(Boolean)
      else p[i] = input.value.trim()
    }
    newPlayers.push(p)
  }
  sheetDraft.players = newPlayers
}

// writes out what changed, for the log
function describeChanges(before, after) {
  if (!before) return 'made the sheet for ' + after.name + ' (' + after.players.filter(p => p[0]).length + ' players)'
  let changes = []
  let labels = { name: 'team name', tag: 'tag', coach: 'coach', fav: 'favorite Plat Chat member', fact: 'team fun fact', region: 'region' }
  for (let f in labels) {
    if ((before[f] || '') != (after[f] || '')) changes.push(labels[f] + ': "' + (before[f] || '') + '" -> "' + (after[f] || '') + '"')
  }
  let oldByName = {}
  for (let p of before.players) oldByName[simple(p[0])] = p
  let newNames = after.players.map(p => simple(p[0]))
  let playerLabels = ['name', 'say it', 'spectra name', 'pronouns', 'role', 'IGL', 'fun facts', 'sub', 'Riot ID']
  for (let p of after.players) {
    let old = oldByName[simple(p[0])]
    if (!old) { changes.push('added player ' + p[0]); continue }
    let what = []
    for (let i = 1; i <= 8; i++) {
      let a = i == 6 ? (old[6] || []).join(' | ') : String(old[i] == null ? '' : old[i])
      let b = i == 6 ? (p[6] || []).join(' | ') : String(p[i] == null ? '' : p[i])
      if (i == 5 || i == 7) { a = String(!!old[i]); b = String(!!p[i]) }
      if (a != b) what.push(playerLabels[i])
    }
    if (what.length) changes.push('edited ' + p[0] + ' (' + what.join(', ') + ')')
  }
  for (let p of before.players) {
    if (!newNames.includes(simple(p[0]))) changes.push('removed player ' + p[0])
  }
  return changes.length ? changes.join('; ') : 'no changes'
}

$('add-sheet-btn').addEventListener('click', () => startEditing('', true))

$('sheet-editor').addEventListener('click', async e => {
  if (e.target.id == 'sheet-add-player') {
    readDraft()
    sheetDraft.players.push(['', '', '', '', '', false, [], false, ''])
    showSheetEditor()
    return
  }
  let remove = e.target.closest('[data-remove-player]')
  if (remove) {
    readDraft()
    sheetDraft.players.splice(parseInt(remove.dataset.removePlayer), 1)
    showSheetEditor()
    return
  }
  if (e.target.id == 'sheet-cancel') {
    editingSheet = null
    sheetDraft = null
    showSheetEditor()
    return
  }
  let saveBtn = e.target.closest('#sheet-save')
  let deleteBtn = e.target.closest('#sheet-delete')
  if (!saveBtn && !deleteBtn) return

  readDraft()
  let d = sheetDraft
  if (!d.code || !d.name) {
    $('sheet-msg').className = 'error'
    $('sheet-msg').textContent = 'The team needs a code and a name.'
    return
  }
  let before = mediaTeam(d.code)
  if (d.isNew && before) {
    $('sheet-msg').className = 'error'
    $('sheet-msg').textContent = 'There is already a sheet for ' + d.code + '. Use Edit on that team instead.'
    return
  }
  let sheet = { region: d.region, code: d.code, name: d.name, tag: d.tag, color: d.color || '#c9daf8', coach: d.coach, fav: d.fav, fact: d.fact,
    players: d.players.filter(p => p[0]) }
  let change = deleteBtn ? 'deleted the sheet for ' + d.name : describeChanges(before, sheet)
  try {
    await saveSheet(sheet, change, !!deleteBtn)
    editingSheet = null
    sheetDraft = null
    showMessage(deleteBtn ? 'Team sheet deleted.' : 'Team sheet saved.')
    redraw()
  } catch (err) {
    $('sheet-msg').className = 'error'
    $('sheet-msg').textContent = 'Could not save: ' + err.message
  }
})


// ---------- PEOPLE (admins and the manager) ----------

let peopleList = []

// preview only: fake people so you can see how the page works
function testPeople() {
  let list = readLocal('talent-test-people', null)
  if (!list) {
    let now = new Date().toISOString()
    list = [
      { user_id: 'me', name: 'shovels03', role: 'manager', last_seen: now },
      { user_id: 't1', name: 'Test Admin', role: 'admin', role_by: 'shovels03', role_at: now, last_seen: now },
      { user_id: 't2', name: 'Test Caster', role: 'talent', role_by: 'Test Admin', role_at: now, last_seen: now },
      { user_id: 't3', name: 'Test Viewer', role: 'viewer', last_seen: now }
    ]
  }
  return list
}

async function showPeople() {
  let base = location.origin + location.pathname
  $('viewer-link').value = base
  if (!isLive) {
    // preview has no real login so the links are just examples here
    $('viewer-link').value = 'https://pcmt-talent.pages.dev/'
    $('talent-link').value = 'https://pcmt-talent.pages.dev/?join=example-code'
    peopleList = testPeople()
    $('people-msg').className = 'small'
    $('people-msg').textContent = 'Preview: these are made up people. On the real site everyone who logs in shows up here.'
    showPeopleTable()
    return
  }
  try {
    let code = await db('/rest/v1/rpc/talent_join_code', 'POST', {})
    $('talent-link').value = base + '?join=' + code
  } catch (err) {
    $('talent-link').value = 'Could not get it: ' + err.message
  }
  try {
    peopleList = await db('/rest/v1/rpc/talent_people_list', 'POST', {}) || []
  } catch (err) {
    $('people-msg').className = 'error'
    $('people-msg').textContent = 'Could not load people: ' + err.message
    return
  }
  showPeopleTable()
}

function showPeopleTable() {
  let words = simple($('people-search').value).split(/\s+/).filter(Boolean)
  let list = peopleList.filter(p => words.every(w => simple(p.name + ' ' + p.role).includes(w)))
  // highest role first
  let order = { manager: 0, admin: 1, talent: 2, viewer: 3 }
  list.sort((a, b) => order[a.role] - order[b.role] || String(a.name).localeCompare(String(b.name)))

  let html = '<thead><tr><th>Name</th><th>Role</th><th>Given by</th><th>Last on</th><th></th></tr></thead><tbody>'
  for (let p of list) {
    html += `<tr><td class="bold">${clean(p.name)}${me && p.user_id == me.id ? ' <span class="small">(you)</span>' : ''}</td><td>${clean(ROLE_NAMES[p.role] || p.role)}</td>`
    html += `<td class="small">${p.role_by ? clean(p.role_by) + ', ' + clean(shortDate(Date.parse(p.role_at))) : '-'}</td>`
    html += `<td class="small">${clean(timeAgo(Date.parse(p.last_seen)))}</td><td style="white-space:nowrap">`
    // buttons for what you're allowed to do
    if (me && p.user_id != me.id && p.role != 'manager') {
      let options = []
      if (myRole == 'manager') options = ['admin', 'talent', 'viewer']
      else if (myRole == 'admin' && (p.role == 'talent' || p.role == 'viewer')) options = ['talent', 'viewer']
      for (let r of options) {
        if (r == p.role) continue
        let label = r == 'viewer' ? 'Take ' + ROLE_NAMES[p.role] : 'Make ' + ROLE_NAMES[r]
        html += `<button data-set-role="${r}" data-user="${clean(p.user_id)}">${label}</button> `
      }
    }
    html += '</td></tr>'
  }
  if (list.length == 0) html += '<tr><td colspan="5" class="grey">Nobody yet. People show up here after they log in once.</td></tr>'
  html += '</tbody>'
  $('people-table').innerHTML = html
}

$('people-search').addEventListener('input', showPeopleTable)
$('people-table').addEventListener('click', async e => {
  let b = e.target.closest('[data-set-role]')
  if (!b) return
  let person = peopleList.find(p => p.user_id == b.dataset.user)
  if (!isLive) {
    person.role = b.dataset.setRole
    person.role_by = 'shovels03'
    person.role_at = new Date().toISOString()
    saveLocal('talent-test-people', peopleList)
    showMessage(person.name + ' is now ' + ROLE_NAMES[person.role] + '.')
    showPeopleTable()
    return
  }
  try {
    await db('/rest/v1/rpc/talent_set_role', 'POST', { p_user: b.dataset.user, p_role: b.dataset.setRole })
    showMessage((person ? person.name : 'They') + ' is now ' + ROLE_NAMES[b.dataset.setRole] + '.')
    showPeople()
  } catch (err) {
    showMessage('Could not change it: ' + err.message)
  }
})
$('copy-talent-link').addEventListener('click', () => {
  if (navigator.clipboard) navigator.clipboard.writeText($('talent-link').value).then(() => showMessage('Talent link copied.'), () => {})
})
$('copy-viewer-link').addEventListener('click', () => {
  if (navigator.clipboard) navigator.clipboard.writeText($('viewer-link').value).then(() => showMessage('Viewer link copied.'), () => {})
})
$('new-talent-link').addEventListener('click', async () => {
  if (!isLive) { showMessage('On the real site this makes a new code and the old link stops working.'); return }
  try {
    let code = await db('/rest/v1/rpc/talent_new_join_code', 'POST', {})
    $('talent-link').value = location.origin + location.pathname + '?join=' + code
    showMessage('New talent link made. The old one doesnt work anymore.')
  } catch (err) {
    showMessage('Could not make a new one: ' + err.message)
  }
})


// ---------- NOTES PAGE ----------
// every note anyone has sent, for the season you're on

let npKind = ''

function showNotesPage() {
  let season = currentSeason
  let picked = $('np-game').value
  let html = '<option value="">All games</option><option value="general">General notes (no game)</option>' + gameOptions(season, picked)
  $('np-game').innerHTML = html
  $('np-game').value = picked || ''

  let words = simple($('np-search').value).split(/\s+/).filter(Boolean)
  let list = sortNotes(notesForSeason(season).filter(n => {
    if (npKind && n.kind != npKind) return false
    if (picked == 'general' && n.series) return false
    if (picked && picked != 'general' && n.series != picked) return false
    if (words.length) {
      let text = simple([n.body, n.author_name, (n.teams || []).join(' '), (n.players || []).map(playerName).join(' '), n.series ? gameName(n.series) : 'general'].join(' '))
      if (!words.every(w => text.includes(w))) return false
    }
    return true
  }))
  $('np-count').textContent = list.length + ' note' + (list.length == 1 ? '' : 's')
  $('np-list').innerHTML = list.length ? list.map(n => noteHtml(n)).join('') : '<p class="grey">No notes yet.</p>'
}


// ---------- LOG PAGE ----------

function gameName(key) {
  if (String(key).startsWith('hl|')) {
    let bits = String(key).split('|')
    return 'Stats highlights (' + bits[1] + '), ' + bits.slice(2).join('|')
  }
  let g = gamesByKey[key]
  if (g) return g.a + ' vs ' + g.b + ', ' + shortDate(g.start)
  return String(key).split('|').slice(1).join(' vs ')
}

// says where the thing that changed lives on the site
function whereText(row) {
  if (row.item == 'sheet') return 'Teams page: ' + (row.team || '')
  if (row.item == 'highlights') return 'Stats page: highlights'
  if (row.item == 'role') return 'People page: ' + (row.player || '')
  if (row.item == 'fact') {
    if (row.player) return 'Facts page: ' + row.player + (row.team ? ' (' + row.team + ')' : '')
    if (row.team) return 'Facts page: ' + row.team
    return 'Facts page: general'
  }
  if (row.item == 'vod') return 'VODs page: ' + gameName(row.series)
  if (row.item == 'clip') return 'VODs page, clips: ' + gameName(row.series)
  if (row.item == 'veto') return 'Game Day: ' + gameName(row.series)
  // notes
  let about = []
  if (row.team) about.push(row.team)
  if (row.player) about = about.concat(String(row.player).split(', ').map(playerName))
  let text = row.series ? 'Notes: ' + gameName(row.series) + ' (Notes page + VODs)' : 'Notes: general (Notes page)'
  if (String(row.series).startsWith('hl|')) text = 'Stats page: ' + gameName(row.series)
  if (about.length) text += ', about ' + about.join(', ')
  return text
}

const ITEM_NAMES = { note: 'note', fact: 'fact', vod: 'VOD link', clip: 'clip', veto: 'map veto', sheet: 'team sheet', highlights: 'highlights', role: 'role' }

function showLog() {
  let search = simple($('log-search').value).trim()
  let list = logRows.filter(r => {
    if (logItem && r.item != logItem) return false
    if (search && !simple([r.who_name, r.action, r.item, whereText(r), r.details, r.old_text].join(' ')).includes(search)) return false
    return true
  })
  let html = '<thead><tr><th>When (ET)</th><th>Who</th><th>What</th><th>Where</th><th>Details</th></tr></thead><tbody>'
  for (let r of list.slice(0, 500)) {
    let action = ['added', 'edited', 'deleted'].includes(r.action) ? r.action : 'edited'
    html += '<tr>'
    html += `<td style="white-space:nowrap">${clean(gameTime(Date.parse(r.created_at)).replace(' ET', ''))}</td>`
    html += `<td class="bold">${clean(r.who_name || 'Someone')}</td>`
    html += `<td class="what-${action}">${clean(r.action)} ${clean(ITEM_NAMES[r.item] || r.item)}</td>`
    html += `<td>${clean(whereText(r))}</td>`
    html += '<td>'
    if (r.old_text) html += `<span class="old">${clean(r.old_text)}</span><br>`
    html += clean(r.details || '')
    html += '</td></tr>'
  }
  if (list.length == 0) html += '<tr><td colspan="5" class="grey">Nothing in the log yet.</td></tr>'
  html += '</tbody>'
  $('log-table').innerHTML = html
}


// ---------- NOTES WINDOW ----------

let noteGame = undefined
let noteKind = 'fact'
let noteTags = []
let noteScope = 'game'
let notesSeen = readLocal('talent-notes-seen') || 0

function openNotes(gameKey, tagPlayerId) {
  $('notes-box').classList.remove('hidden')
  if (gameKey !== undefined) noteGame = gameKey || ''
  if (tagPlayerId) noteTags = ['p:' + tagPlayerId]
  showNotesBox()
  $('note-text').focus()
  notesSeen = Date.now()
  saveLocal('talent-notes-seen', notesSeen)
  updateBadge()
}

function closeNotes() {
  $('notes-box').classList.add('hidden')
}

function showNotesBox() {
  let season = currentSeason
  if (noteGame === undefined) noteGame = currentGame || ''
  $('note-game').innerHTML = gameOptions(season, noteGame, true)
  $('note-game').value = noteGame || ''

  for (let b of $('note-kind').querySelectorAll('button')) b.classList.toggle('on', b.dataset.kind == noteKind)

  // buttons to tag the teams / players in the game
  let g = gamesByKey[noteGame]
  let tagHtml = ''
  if (g) {
    let st = getStats(g.season)
    for (let code of [g.a, g.b]) {
      tagHtml += `<button data-tag="t:${clean(code)}" class="${noteTags.includes('t:' + code) ? 'on' : ''}"><b>${clean(code)}</b></button>`
      let ids = Object.keys(st.P).filter(id => st.P[id].team == code && !st.P[id].sub)
      if (ids.length == 0) ids = Object.keys(players).filter(id => players[id].team == code && onCurrentRoster(id, g))
      ids.sort((a, b) => playerName(a).localeCompare(playerName(b)))
      for (let id of ids) tagHtml += `<button data-tag="p:${clean(id)}" class="${noteTags.includes('p:' + id) ? 'on' : ''}">${clean(playerName(id))}</button>`
    }
  } else {
    tagHtml = '<span class="small">Pick a game to tag its teams and players.</span>'
  }
  $('note-tags').innerHTML = tagHtml
  $('note-where').textContent = g ? 'Goes to VOD notes' : ''

  let list = noteScope == 'game' && g ? notesForGame(g) : sortNotes(notesForSeason(season))
  if (list.length) $('notes-list').innerHTML = list.slice(0, 80).map(n => noteHtml(n, noteScope == 'game' && n.series == noteGame)).join('')
  else $('notes-list').innerHTML = '<p class="small">No notes yet.</p>'
}

function updateBadge() {
  let count = notes.filter(n => Date.parse(n.created_at) > notesSeen && n.author != 'me' && !(me && n.author == me.id)).length
  let boxOpen = !$('notes-box').classList.contains('hidden')
  $('notes-badge').textContent = count
  $('notes-badge').classList.toggle('hidden', count == 0 || boxOpen)
}

async function sendNote() {
  let text = $('note-text').value.trim()
  if (!text) { $('note-text').focus(); return }
  let g = gamesByKey[noteGame]
  let note = {
    series: g ? g.key : null,
    event: g ? g.season : currentSeason,
    kind: noteKind,
    body: text,
    teams: noteTags.filter(t => t.startsWith('t:')).map(t => t.slice(2)),
    players: noteTags.filter(t => t.startsWith('p:')).map(t => t.slice(2))
  }
  $('note-send').disabled = true
  $('note-msg').className = ''
  $('note-msg').textContent = 'Sending...'
  try {
    await addNote(note)
    $('note-text').value = ''
    noteTags = []
    $('note-msg').className = 'ok'
    $('note-msg').textContent = g ? 'Sent to VOD notes.' : 'Sent.'
    setTimeout(() => { $('note-msg').textContent = '' }, 3500)
    redraw()
  } catch (err) {
    $('note-msg').className = 'error'
    $('note-msg').textContent = 'Could not send: ' + err.message
  }
  $('note-send').disabled = false
}


// ---------- pages ----------

const PAGE_NAMES = { stats: 'Stats', gameday: 'Game Day', notes: 'Notes', vods: 'VODs', database: 'Database', teams: 'Teams', log: 'Log', people: 'People' }

function showPage(page) {
  if (!PAGE_NAMES[page]) page = 'stats'
  if (page == 'people' && !canAdmin()) page = 'stats'
  currentPage = page
  $('page-title').textContent = PAGE_NAMES[page]
  for (let name in PAGE_NAMES) {
    $('page-' + name).classList.toggle('hidden', name != page)
    $('link-' + name).classList.toggle('current', name == page)
  }
  redraw()
  if (page == 'people') showPeople()
  if (page == 'log' && isLive) loadLog().then(showLog).catch(() => {})
}


// redraws whatever page you're on
function redraw() {
  if (!currentSeason) return
  if (currentPage == 'stats') showFacts()
  if (currentPage == 'gameday') showGameDay()
  if (currentPage == 'vods') showVods()
  if (currentPage == 'database') showDatabase()
  if (currentPage == 'teams') showTeams()
  if (currentPage == 'notes') showNotesPage()
  if (currentPage == 'log') showLog()

  let played = getStats(currentSeason).played
  if (!$('notes-box').classList.contains('hidden')) showNotesBox()
  updateBadge()
}

function fillSeasonPicker() {
  let saved = readLocal('talent-season')
  if (!currentSeason || !seasons.find(s => s.id == currentSeason)) {
    if (seasons.find(s => s.id == saved)) currentSeason = saved
    else {
      let na = seasons.find(s => s.region == 'NA' && s.played)
      currentSeason = (na || seasons[0] || {}).id
    }
  }
  let r = (seasons.find(s => s.id == currentSeason) || {}).region || 'NA'
  fsRegion = r
  teamsRegion = r
  showRegionButtons()
}

// the NA / EMEA buttons on every page all do the same thing: switch the whole site to that region
function showRegionButtons() {
  let r = (seasons.find(s => s.id == currentSeason) || {}).region || fsRegion || 'NA'
  for (let b of document.querySelectorAll('.region-pick button')) b.classList.toggle('on', b.dataset.region == r)
}

function setRegion(r) {
  let s = seasons.find(x => x.region == r)
  if (s) currentSeason = s.id
  saveLocal('talent-season', currentSeason)
  fsRegion = r
  teamsRegion = r
  teamsPicked = []
  currentGame = null
  noteGame = undefined
  selectedPlayer = null
  editingHighlights = false
  hlDraft = null
  showRegionButtons()
  redraw()
}
for (let span of document.querySelectorAll('.region-pick')) {
  span.addEventListener('click', e => {
    let b = e.target.closest('button')
    if (b) setRegion(b.dataset.region)
  })
}

async function checkForResults(clicked) {
  $('refresh-btn').disabled = true
  try {
    await loadSeasonData()
    let before = lastResults
    let now = setupData()
    if (now != before) {
      // pop up the new results
      if (before) {
        let oldKeys = before.split('|')[0].split(',')
        let fresh = games.filter(g => g.played && !oldKeys.includes(g.key))
        if (fresh.length) showMessage('New results: ' + fresh.map(g => g.winner + ' won ' + g.a + ' vs ' + g.b + ' ' + g.score[0] + '-' + g.score[1]).join(', '))
      }
      lastResults = now
      recs = null
      fillSeasonPicker()
      redraw()
    } else if (clicked) {
      showMessage('No new results since the last check.')
    }
    let time = easternTime(lastLoaded, { hour: 'numeric', minute: '2-digit' })
    $('sync-status').textContent = dataFrom == FANTASY ? 'Synced ' + time : 'Saved copy (' + time + ')'
    $('sync-status').title = 'Results come from PCMT.gg through the fantasy site. Its sync runs every hour at :17, this page checks every ' + CHECK_EVERY + ' min.'
  } catch (err) {
    $('sync-status').textContent = 'Season data offline'
    $('sync-status').title = err.message
  }
  $('refresh-btn').disabled = false
}


// ---------- clicks and stuff ----------


$('game').addEventListener('change', () => {
  currentGame = $('game').value
  if ($('notes-box').classList.contains('hidden')) noteGame = currentGame
  redraw()
})

$('add-note-btn').addEventListener('click', () => openNotes(currentGame))
$('fs-search').addEventListener('input', showFactsList)
$('fs-season').addEventListener('change', showFactsList)
$('refresh-btn').addEventListener('click', () => checkForResults(true))
$('notes-btn').addEventListener('click', () => {
  if ($('notes-box').classList.contains('hidden')) openNotes()
  else closeNotes()
})
$('notes-close').addEventListener('click', closeNotes)

$('theme-btn').addEventListener('click', () => {
  let light = document.documentElement.classList.toggle('light')
  try { localStorage.setItem('pcmt-light', light ? '1' : '0') } catch (e) {}
  $('theme-btn').textContent = light ? 'Dark mode' : 'Light mode'
})
$('theme-btn').textContent = document.documentElement.classList.contains('light') ? 'Dark mode' : 'Light mode'


$('vod-search').addEventListener('input', showVods)
$('vod-filter').addEventListener('click', e => {
  let b = e.target.closest('button')
  if (!b) return
  vodShow = b.dataset.show
  for (let x of $('vod-filter').querySelectorAll('button')) x.classList.toggle('on', x == b)
  showVods()
})

// remember which games are open in the vod list
$('vod-list').addEventListener('toggle', e => {
  if (e.target.matches && e.target.matches('details.game')) openGames[e.target.dataset.key] = e.target.open
}, true)

// the forms inside each game on the vods page
$('vod-list').addEventListener('submit', async e => {
  e.preventDefault()
  let form = e.target
  let button = form.querySelector('button[type=submit]')
  button.disabled = true
  try {
    if (form.dataset.vodForm) {
      let g = gamesByKey[form.dataset.vodForm]
      let typed = form.url.value.trim()
      let link = goodLink(typed)
      if (typed && !link) throw new Error('use a full https:// link')
      await saveVod(g.key, g.season, link)
      showMessage(link ? 'VOD saved for ' + g.a + ' vs ' + g.b + '.' : 'VOD link removed.')
    } else if (form.dataset.clipForm) {
      let link = goodLink(form.url.value)
      if (!link) throw new Error('use a full https:// link for the clip')
      await addClip({ series: form.dataset.clipForm, title: form.title.value.trim(), url: link, map: form.map.value || null, player: form.player.value || null })
      showMessage('Clip added.')
    } else if (form.dataset.noteForm) {
      let g = gamesByKey[form.dataset.noteForm]
      let text = form.body.value.trim()
      if (text) {
        await addNote({ series: g.key, event: g.season, kind: form.kind.value, body: text, teams: [], players: [] })
        showMessage('Note added.')
      }
    }
    redraw()
  } catch (err) {
    showMessage('Could not save: ' + err.message)
  }
  button.disabled = false
})

$('np-search').addEventListener('input', showNotesPage)
$('np-game').addEventListener('change', showNotesPage)
$('np-kind').addEventListener('click', e => {
  let b = e.target.closest('button')
  if (!b) return
  npKind = b.dataset.kind
  for (let x of $('np-kind').querySelectorAll('button')) x.classList.toggle('on', x == b)
  showNotesPage()
})
$('np-new').addEventListener('click', () => {
  let g = $('np-game').value
  openNotes(g && g != 'general' ? g : '')
})

$('log-search').addEventListener('input', showLog)
$('log-type').addEventListener('click', e => {
  let b = e.target.closest('button')
  if (!b) return
  logItem = b.dataset.item
  for (let x of $('log-type').querySelectorAll('button')) x.classList.toggle('on', x == b)
  showLog()
})

$('db-search').addEventListener('input', showDatabase)
$('db-team').addEventListener('change', showDatabase)
$('db-min').addEventListener('change', showDatabase)
$('db-view').addEventListener('click', e => {
  let b = e.target.closest('button')
  if (!b) return
  dbView = b.dataset.view
  for (let x of $('db-view').querySelectorAll('button')) x.classList.toggle('on', x == b)
  showDatabase()
})

$('db-table').addEventListener('click', e => {
  let th = e.target.closest('[data-sort]')
  if (th) {
    let key = th.dataset.sort
    let [oldKey, oldDir] = dbSort[dbView]
    let textColumn = ['name', 'team', 'role', 'match', 'map', 'stage', 'mvp', 'top'].includes(key)
    dbSort[dbView] = [key, oldKey == key ? -oldDir : (textColumn ? 1 : -1)]
    showDatabase()
    return
  }
  let row = e.target.closest('[data-player]')
  if (row) {
    selectedPlayer = selectedPlayer == row.dataset.player ? null : row.dataset.player
    showDatabase()
    if (selectedPlayer) $('player-box').scrollIntoView()
  }
})

$('team-search').addEventListener('input', showTeams)
if ($('role-filter')) $('role-filter').addEventListener('click', e => {
  let b = e.target.closest('button')
  if (!b) return
  let r = b.dataset.role
  if (teamsRoles.includes(r)) teamsRoles = teamsRoles.filter(x => x != r)
  else teamsRoles.push(r)
  showTeams()
})
$('team-filter').addEventListener('click', e => {
  let b = e.target.closest('button')
  if (!b) return
  let code = b.dataset.team
  if (!code) teamsPicked = []
  else if (teamsPicked.includes(code)) teamsPicked = teamsPicked.filter(x => x != code)
  else {
    teamsPicked.push(code)
    if (teamsPicked.length > 2) teamsPicked.shift() // max 2 at once
  }
  showTeams()
})
$('teams-table').addEventListener('click', e => {
  let edit = e.target.closest('[data-edit-sheet]')
  if (edit) { startEditing(edit.dataset.editSheet); return }
  let make = e.target.closest('[data-new-sheet]')
  if (make) { startEditing(make.dataset.newSheet, true); return }
  let row = e.target.closest('[data-toggle]')
  if (!row) return
  teamsOpen[row.dataset.toggle] = !teamsOpen[row.dataset.toggle]
  showTeams()
})


$('note-game').addEventListener('change', () => {
  noteGame = $('note-game').value
  noteTags = []
  showNotesBox()
})
$('note-kind').addEventListener('click', e => {
  let b = e.target.closest('button')
  if (!b) return
  noteKind = b.dataset.kind
  for (let x of $('note-kind').querySelectorAll('button')) x.classList.toggle('on', x == b)
})
$('note-tags').addEventListener('click', e => {
  let b = e.target.closest('[data-tag]')
  if (!b) return
  let tag = b.dataset.tag
  if (noteTags.includes(tag)) noteTags = noteTags.filter(x => x != tag)
  else noteTags.push(tag)
  b.classList.toggle('on')
})
$('note-send').addEventListener('click', sendNote)
$('note-text').addEventListener('keydown', e => {
  if (e.key == 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault()
    sendNote()
  }
})
document.addEventListener('keydown', e => {
  if (e.key == 'Escape' && !$('notes-box').classList.contains('hidden')) closeNotes()
})

// clicks that can happen anywhere on the page
document.addEventListener('click', async e => {
  // delete a note (click twice)
  let del = e.target.closest('[data-delete-note]')
  if (del) {
    try {
      await deleteNote(del.dataset.deleteNote)
      redraw()
    } catch (err) {
      showMessage('Could not delete it: ' + err.message)
    }
    return
  }

  let pin = e.target.closest('[data-pin-note]')
  if (pin) {
    let note = notes.find(n => String(n.id) == pin.dataset.pinNote)
    if (!note) return
    try {
      await pinNote(note)
      redraw()
    } catch (err) {
      showMessage('Could not pin it: ' + err.message)
    }
    return
  }

  let clip = e.target.closest('[data-delete-clip]')
  if (clip) {
    try {
      await deleteClip(clip.dataset.deleteClip)
      redraw()
    } catch (err) {
      showMessage('Could not remove it: ' + err.message)
    }
    return
  }

  // click a player on the stats page -> go to them in the database
  let p = e.target.closest('#matchup-table [data-player], #leaders [data-player]')
  if (p) {
    selectedPlayer = p.dataset.player
    dbView = 'players'
    for (let x of $('db-view').querySelectorAll('button')) x.classList.toggle('on', x.dataset.view == 'players')
    location.hash = 'database'
    setTimeout(() => $('player-box').scrollIntoView(), 50)
    return
  }

  // click a game in the database -> open it on the vods page
  let open = e.target.closest('[data-open-game]')
  if (open) {
    openGames[open.dataset.openGame] = true
    location.hash = 'vods'
    return
  }

  let notePlayer = e.target.closest('[data-note-player]')
  if (notePlayer) {
    openNotes(currentGame, notePlayer.dataset.notePlayer)
    return
  }

  if (e.target.id == 'close-player') {
    selectedPlayer = null
    showDatabase()
  }
})

window.addEventListener('hashchange', () => showPage(location.hash.slice(1)))


// ---------- installing the app + updates ----------

let myVersion = null
let installPrompt = null
let installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
let isIphone = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform == 'MacIntel' && navigator.maxTouchPoints > 1)

// how to install by hand for each browser
function installSteps() {
  let ua = navigator.userAgent
  if (isIphone) return '<li>Open the site in <b>Safari</b> (other apps on iPhone cant install it).</li><li>Tap the <b>Share</b> button.</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>'
  if (/android/i.test(ua)) return '<li>Open the site in <b>Chrome</b>.</li><li>Tap the <b>⋮</b> menu top right.</li><li>Tap <b>Add to Home screen</b> or <b>Install app</b>.</li>'
  if (/firefox/i.test(ua)) return '<li>Firefox on computers cant install apps.</li><li>Open the site in <b>Chrome</b> or <b>Edge</b> and hit Install app there.</li>'
  if (/edg\//i.test(ua)) return '<li>Click the <b>...</b> menu top right.</li><li>Go to <b>Apps</b> then <b>Install this site as an app</b>.</li>'
  if (/chrome/i.test(ua)) return '<li>Click the <b>install icon</b> at the right end of the address bar (a little screen with an arrow), or</li><li>click the <b>⋮</b> menu top right, then <b>Cast, save and share</b> then <b>Install page as app</b>.</li>'
  if (/safari/i.test(ua)) return '<li>In Safari on a Mac go to <b>File</b> then <b>Add to Dock</b>.</li>'
  return '<li>Open the site in <b>Chrome</b> or <b>Edge</b> and use Install app from the menu.</li>'
}

// version.json gets changed every time I push an update
async function checkVersion() {
  if (!isLive) return
  try {
    let res = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })
    let v = await res.json()
    if (myVersion == null) myVersion = v.build
    else if (v.build != myVersion) $('update-bar').classList.remove('hidden')
  } catch (e) {}
}

if (isLive) {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {})
  checkVersion()
  setInterval(checkVersion, 2 * 60000)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion() })
  // always show it, if the browser cant do the 1 click install the button shows how to do it by hand
  if (!installed) $('install-btn').classList.remove('hidden')
}

window.addEventListener('beforeinstallprompt', e => {
  if (!isLive) return
  e.preventDefault()
  installPrompt = e
  $('install-btn').classList.remove('hidden')
})
window.addEventListener('appinstalled', () => {
  $('install-btn').classList.add('hidden')
  showMessage('PCMT Hub is installed.')
})
$('install-btn').addEventListener('click', () => {
  if (installPrompt) {
    installPrompt.prompt()
    installPrompt.userChoice.then(() => {
      installPrompt = null
      $('install-btn').classList.add('hidden')
    })
  } else {
    $('install-steps').innerHTML = installSteps()
    $('ios-help').classList.toggle('hidden')
  }
})
$('ios-ok').addEventListener('click', () => $('ios-help').classList.add('hidden'))
$('update-btn').addEventListener('click', async () => {
  try {
    let reg = await navigator.serviceWorker.getRegistration()
    if (reg) await reg.update()
  } catch (e) {}
  location.reload()
})


// ---------- logging in ----------

function discordName(meta) {
  let options = [meta.custom_claims && meta.custom_claims.global_name, meta.full_name, meta.name, meta.user_name, meta.preferred_username]
  for (let n of options) {
    n = String(n || '').replace(/#0$/, '').trim()
    if (/[\p{L}\p{N}]/u.test(n)) return n.slice(0, 40)
  }
  return 'Talent'
}

function showLogin(part) {
  $('login-box').classList.toggle('hidden', !part)
  $('login-part').classList.toggle('hidden', part != 'login')
  $('no-access').classList.toggle('hidden', part != 'no')
  $('checking').classList.toggle('hidden', part != 'checking')
}

// discord sends you back here with the login in the address
function grabLoginFromUrl() {
  let hash = location.hash || ''
  if (hash.includes('error_description=')) {
    $('login-error').textContent = new URLSearchParams(hash.slice(1)).get('error_description')
    history.replaceState(null, '', location.pathname)
    return
  }
  if (!hash.includes('access_token=')) return
  let q = new URLSearchParams(hash.slice(1))
  session = { access_token: q.get('access_token'), refresh_token: q.get('refresh_token'), expires_at: Date.now() + (parseInt(q.get('expires_in')) || 3600) * 1000 }
  saveLocal('talent-auth', session)
  history.replaceState(null, '', location.pathname + '#stats')
}

async function logIn(tries) {
  tries = tries || 0
  if (!isLive) {
    // test copy, no login
    me = { id: 'me', name: 'Preview' }
    myRole = 'manager'
    isAdmin = true
    return true
  }

  grabLoginFromUrl()
  if (!session) session = readLocal('talent-auth')
  if (!session || !session.access_token) {
    showLogin('login')
    return false
  }

  showLogin('checking')
  try {
    let user = await db('/auth/v1/user')
    let meta = user.user_metadata || {}
    me = { id: user.id, name: discordName(meta) }

    // make a profile so admins can find them by name (doesn't overwrite one from the fantasy site)
    try {
      await db('/rest/v1/profiles', 'POST', { id: user.id, name: me.name, avatar_url: meta.avatar_url || null }, 'resolution=ignore-duplicates,return=minimal')
      let profile = await db('/rest/v1/profiles?select=name&id=eq.' + user.id)
      if (profile && profile[0] && profile[0].name) me.name = profile[0].name
    } catch (e) {}

    // saves you to the people list + gets your role (anyone logged in is at least a viewer)
    myRole = await db('/rest/v1/rpc/talent_hello', 'POST', {}) || 'viewer'

    // came in on the talent link?
    let joinCode = readLocalText('talent-join')
    if (joinCode) {
      try { localStorage.removeItem('talent-join') } catch (e) {}
      try {
        myRole = await db('/rest/v1/rpc/talent_join', 'POST', { p_code: joinCode }) || myRole
        setTimeout(() => showMessage('Welcome! You have the ' + ROLE_NAMES[myRole] + ' role.'), 1500)
      } catch (err) {
        setTimeout(() => showMessage(err.message), 1500)
      }
    }
    isAdmin = canAdmin()
    showLogin(null)
    return true
  } catch (err) {
    if (err.status == 401 || err.status == 403) {
      // dont log out just bc wifi blipped
      let ok = await refreshLogin(true)
      if (ok === true && tries < 1) return logIn(tries + 1)
      if (ok === null) {
        showLogin('no')
        $('my-id').textContent = 'Could not reach the login server. Trying again...'
        setTimeout(() => logIn().then(good => { if (good && !started) start() }), 15000)
        return false
      }
      session = null
      saveLocal('talent-auth', null)
      showLogin('login')
      return false
    }
    if (!err.status) {
      // no internet yet probably
      showLogin('no')
      $('my-id').textContent = 'Could not reach the server. Trying again...'
      setTimeout(() => logIn().then(good => { if (good && !started) start() }), 15000)
      return false
    }
    showLogin('no')
    $('my-id').textContent = 'Could not check your account (' + err.message + '). Has talent-setup.sql been run?'
    return false
  }
}

async function logOut() {
  try {
    if (session) await fetch(SUPABASE_URL + '/auth/v1/logout', { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + session.access_token } })
  } catch (e) {}
  try { localStorage.removeItem('talent-auth') } catch (e) {}
  location.href = location.pathname
}

$('login-btn').addEventListener('click', () => {
  location.href = SUPABASE_URL + '/auth/v1/authorize?provider=discord&redirect_to=' + encodeURIComponent(location.origin + location.pathname)
})
$('logout-btn').addEventListener('click', logOut)
$('logout-btn2').addEventListener('click', logOut)
$('retry-btn').addEventListener('click', async () => { if (await logIn()) start() })
$('copy-id').addEventListener('click', () => {
  if (navigator.clipboard) navigator.clipboard.writeText($('my-id').textContent).then(() => showMessage('Copied.'), () => {})
})


// ---------- start ----------

let started = false

async function start() {
  if (started) return
  started = true

  $('logged-in').textContent = 'Logged in: ' + me.name + ' (' + ROLE_NAMES[myRole] + ')'
  $('notes-btn').classList.remove('hidden')
  // turns buttons on/off for your role (see style.css)
  document.body.classList.toggle('can-talent', canTalent())
  document.body.classList.toggle('can-admin', canAdmin())
  if (isLive) $('logout-btn').classList.remove('hidden')
  else $('preview-note').classList.remove('hidden')

  try { await loadNotes() } catch (err) { showMessage('Could not load notes: ' + err.message) }
  try { await loadVods() } catch (err) { showMessage('Could not load VODs: ' + err.message) }
  try { await loadLog() } catch (err) { showMessage('Could not load the log: ' + err.message) }
  try { await loadHighlights() } catch (err) { showMessage('Could not load highlight edits: ' + err.message) }
  try { await loadSheets() } catch (err) { showMessage('Could not load team sheet edits: ' + err.message) }
  try { await loadVetos() } catch (err) { showMessage('Could not load map vetoes: ' + err.message) }
  setupGameDay()
  await checkForResults(false)
  showPage(location.hash.slice(1))

  // check for new results every few minutes
  setInterval(() => checkForResults(false), CHECK_EVERY * 60000)

  // check for new notes from everyone else every 15 seconds
  if (isLive) {
    setInterval(async () => {
      if (document.hidden) return
      let before = JSON.stringify([notes.length, notes[0] && notes[0].id, vods, clips.length, facts, logRows[0] && logRows[0].id, sheetEdits, savedHighlights, vetos])
      try {
        await loadNotes()
        await loadVods()
        await loadLog()
        await loadSheets()
        await loadHighlights()
        await loadVetos()
      } catch (e) { return }
      let after = JSON.stringify([notes.length, notes[0] && notes[0].id, vods, clips.length, facts, logRows[0] && logRows[0].id, sheetEdits, savedHighlights, vetos])
      if (before == after) return
      // dont redraw while someone is typing in the page (it would wipe what they typed)
      let typing = document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) && !$('notes-box').contains(document.activeElement)
      if (typing) updateBadge()
      else redraw()
    }, 15000)
  }
}

// refresh login when you come back to the app
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && isLive && session) refreshLogin()
})

logIn().then(ok => { if (ok) start() })
