// GAME DAY page
// pick game -> paste veto -> shows the maps + who's good on them
// vetos save to supabase so everyones looking at the same thing

var vetos = {} // key -> row
let gdKey = null // 'custom|A|B' if no game on the schedule
let gdTeams = [null, null]
var editingVeto = false


// ----- save / load -----

async function loadVetos() {
  if (!isLive) { vetos = readLocal('talent-test-vetos') || {}; return }
  let rows = await db('/rest/v1/talent_vetos?select=*&limit=5000') || []
  vetos = {}
  for (let r of rows) vetos[r.series] = r
}

async function saveVeto(key, body) {
  let old = vetos[key]
  if (!body) {
    if (isLive) await db('/rest/v1/talent_vetos?series=eq.' + encodeURIComponent(key), 'DELETE')
    delete vetos[key]
  } else {
    let row = { series: key, body: body.slice(0, 4000), updated_by_name: me.name, updated_at: new Date().toISOString() }
    if (isLive) await db('/rest/v1/talent_vetos', 'POST', row, 'resolution=merge-duplicates')
    vetos[key] = row
  }
  if (!isLive) {
    saveLocal('talent-test-vetos', vetos)
    testLog(!body ? 'deleted' : old ? 'edited' : 'added', 'veto', { series: key }, (body || (old && old.body) || '').slice(0, 300))
  }
}


// ----- reading the veto text -----
// made for the veto tool output, looks like:
//   Team A vs Team B
//   1 · Ban
//   Team A banned Corrode
//   Team B chose Defense on Sunset
//   Attack: GENG · Defense: XLG
// etc. if they change the format this will probly break lol

function parseVeto(text) {
  var v = {names: [], bo: null, steps: [], maps: [], bans: [], code: null, nameToCode: {}}
  let lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  let header = ''
  let lastSideMap = null
  for (let line of lines) {
    let m
    if ((m = /^\d+\s*[·.\-:)]\s*(.+)$/.exec(line))) { header = m[1].toLowerCase(); continue }
    if ((m = /^best of\s*(\d)/i.exec(line))) { v.bo = parseInt(m[1]); continue }
    if ((m = /^pcmt\s*[·\-:]\s*(\S+)$/i.exec(line))) { v.code = m[1]; continue }
    if ((m = /^attack:\s*(\S+)\s*[·|,\-]\s*defen[cs]e:\s*(\S+)/i.exec(line))) {
      if (lastSideMap) {
        lastSideMap.attack = m[1]
        lastSideMap.defense = m[2]
        // now we know the code for whoever picked the side
        if (lastSideMap.chooser) v.nameToCode[lastSideMap.chooser] = lastSideMap.chose == 'Attack' ? m[1] : m[2]
      }
      continue
    }
    if ((m = /^(.+?)\s+(banned|picked)\s+(.+)$/i.exec(line))) {
      let step = { team: m[1].trim(), act: m[2].toLowerCase() == 'banned' ? 'ban' : 'pick', map: m[3].trim() }
      v.steps.push(step)
      if (step.act == 'ban') v.bans.push(step)
      else v.maps.push({ map: step.map, pickedBy: step.team })
      continue
    }
    if ((m = /^(.+?)\s+chose\s+(attack|defen[cs]e)\s+on\s+(.+)$/i.exec(line))) {
      let mapName = m[3].trim()
      let mp = v.maps.find(x => x.map.toLowerCase() == mapName.toLowerCase())
      if (!mp) { mp = { map: mapName, pickedBy: null }; v.maps.push(mp) }
      if (/decider/.test(header) || !mp.pickedBy) mp.decider = true
      mp.chooser = m[1].trim()
      mp.chose = /^att/i.test(m[2]) ? 'Attack' : 'Defense'
      v.steps.push({ team: mp.chooser, act: 'side', map: mp.map, side: mp.chose, decider: mp.decider })
      lastSideMap = mp
      continue
    }
    if ((m = /^(.+?)\s+vs\.?\s+(.+)$/i.exec(line)) && v.names.length == 0) { v.names = [m[1].trim(), m[2].trim()]; continue }
  }
  return v
}

// full team name -> code
function vetoCode(v, name) {
  if (!name) return null
  if (v.nameToCode[name]) return v.nameToCode[name]
  let want = simple(name)
  for (let code of regionTeamCodes()) {
    if (simple(team(code, currentSeason).name) == want || simple(code) == want) return code
  }
  return null
}

// all the teams in this season
function regionTeamCodes() {
  let codes = {}
  for (let g of seasonGames(currentSeason)) { codes[g.a] = true; codes[g.b] = true }
  return Object.keys(codes).sort()
}


// ----- picking the game -----

function gdGame() {
  if (gdKey && gamesByKey[gdKey]) return gamesByKey[gdKey]
  // no real game, fake one so teamCard() doesnt break
  let region = (seasons.find(s => s.id == currentSeason) || {}).region || 'NA'
  return { key: gdKey, a: gdTeams[0], b: gdTeams[1], season: currentSeason, region: region, start: Date.now(), played: false, maps: [], stats: {}, score: [0, 0], stage: '', fake: true }
}

function pickGdGame(key) {
  let g = gamesByKey[key]
  if (g) {
    gdKey = key
    gdTeams = [g.a, g.b]
  }
}

function fillGdPickers() {
  // switched season? go back to the next game
  let g = gamesByKey[gdKey]
  if (gdKey && !gdKey.startsWith('custom|') && (!g || g.season != currentSeason)) gdKey = null
  if (gdKey && gdKey.startsWith('custom|') && !regionTeamCodes().includes(gdTeams[0])) gdKey = null
  if (!gdKey) {
    let next = nextGame(currentSeason)
    if (next) pickGdGame(next.key)
  }
  $('gd-game').innerHTML = '<option value="">Pick a game</option>' + gameOptions(currentSeason, gdKey)
  $('gd-game').value = gamesByKey[gdKey] ? gdKey : ''
  var opts = '<option value="">Team</option>' + regionTeamCodes().map(c => `<option value="${clean(c)}">${clean(c)} - ${clean(team(c, currentSeason).name)}</option>`).join('')
  $('gd-a').innerHTML = opts
  $('gd-b').innerHTML = opts
  $('gd-a').value = gdTeams[0] || ''
  $('gd-b').value = gdTeams[1] || ''
}


// ----- map stuff -----

// every time a map got played this season
function mapGames(st, mapName) {
  let list = []
  for (let g of st.played) {
    for (let m of g.maps) if (m.map == mapName) list.push({ g: g, m: m })
  }
  return list
}

// one teams results on a map
function teamOnMap(st, code, mapName) {
  let res = []
  for (let x of mapGames(st, mapName)) {
    if (x.g.a != code && x.g.b != code) continue
    let us = x.g.a == code ? x.m.a : x.m.b
    let them = x.g.a == code ? x.m.b : x.m.a
    let opp = x.g.a == code ? x.g.b : x.g.a
    res.push({ us: us, them: them, opp: opp, won: us > them, date: x.g.start })
  }
  return res
}

function recordText(res) {
  if (!res.length) return null
  let w = res.filter(r => r.won).length
  let rd = res.reduce((n, r) => n + r.us - r.them, 0)
  return `${w}-${res.length - w}, ${plusMinus(rd)} rounds`
}

// players numbers on a map, only for these 2 teams
function playersOnMap(st, codes, mapName) {
  let P = {}
  for (let x of mapGames(st, mapName)) {
    for (let id in (x.m.k || {})) {
      let tm = x.g.side ? x.g.side[id] : null
      if (!codes.includes(tm)) continue
      if (!P[id]) P[id] = { id: id, name: playerName(id), team: tm, maps: 0, k: 0, best: 0, a: 0, fb: 0, withS: 0, won: 0 }
      let p = P[id]
      p.team = tm
      p.maps++
      p.k += x.m.k[id]
      p.best = Math.max(p.best, x.m.k[id])
      let us = x.g.a == tm ? x.m.a : x.m.b
      let them = x.g.a == tm ? x.m.b : x.m.a
      if (us > them) p.won++
      // m.s = [assists, fb]. older games dont have it
      if (x.m.s && x.m.s[id]) { p.a += x.m.s[id][0]; p.fb += x.m.s[id][1]; p.withS++ }
    }
  }
  return Object.values(P)
}

// pick/ban counts from saved vetos
function vetoHistory(mapName) {
  let picks = 0, bans = 0, decider = 0
  for (let key in vetos) {
    let v = parseVeto(vetos[key].body)
    for (let b of v.bans) if (b.map.toLowerCase() == mapName.toLowerCase()) bans++
    for (let m of v.maps) if (m.map.toLowerCase() == mapName.toLowerCase()) { if (m.decider && !m.pickedBy) decider++; else picks++ }
  }
  return { picks: picks, bans: bans, decider: decider, total: Object.keys(vetos).length }
}


// ----- draw it -----

function showGameDay() {
  fillGdPickers()
  let g = gdGame()
  let st = getStats(currentSeason)
  // if the game already happened leave it out of the map numbers
  let before = g.played ? Object.assign({}, st, { played: st.played.filter(x => x.key != g.key) }) : st
  let A = g.a, B = g.b
  let ready = A && B && A != B

  for (let id of ['gd-maps', 'gd-teams', 'gd-pool', 'gd-players', 'gd-notes', 'gd-veto', 'gd-head', 'gd-h2h', 'gd-veto-by']) $(id).innerHTML = ''
  if (!ready) {
    $('gd-head').innerHTML = '<p class="grey">Pick a game, or pick two teams.</p>'
    $('gd-notes-box').classList.add('hidden')
    return
  }

  // header
  let head = `<h2 style="margin:4px 0">${teamTag(A, g.season, true)} <span class="grey">vs</span> ${teamTag(B, g.season, true)}</h2><p class="small">`
  if (!g.fake) head += clean(gameTime(g.start)) + ' - ' + clean(g.stage || '') + (g.bo ? ' - Bo' + g.bo : '')
  else head += 'Not on the schedule (picked by hand)'
  if (g.played) head += ' - <b>Final ' + g.score[0] + '-' + g.score[1] + '</b> ' + g.maps.map(m => clean(m.map) + ' ' + m.a + '-' + m.b).join(', ')
  head += '</p>'
  $('gd-head').innerHTML = head
  $('gd-h2h').textContent = g.fake ? '' : headToHead(g)

  // veto
  let saved = vetos[gdKey]
  let v = saved ? parseVeto(saved.body) : null
  if (saved) $('gd-veto-by').textContent = 'saved by ' + (saved.updated_by_name || 'someone') + ', ' + timeAgo(Date.parse(saved.updated_at))
  $('gd-veto-edit').textContent = saved ? 'Edit veto' : 'Paste veto'
  $('gd-veto-form').classList.toggle('hidden', !editingVeto)
  if (v) $('gd-veto').innerHTML = vetoHtml(v, before, A, B)
  else $('gd-veto').innerHTML = '<p class="grey">No veto yet. ' + (canTalent() ? 'Hit Paste veto and paste it in once it\'s done.' : 'Talent can paste it in once it\'s done.') + '</p>'

  // map cards
  let html = ''
  if (v && v.maps.length) {
    v.maps.forEach((mp, i) => { html += mapCard(mp, i, v, before, A, B, g) })
  } else if (g.played && g.maps.length) {
    // no veto saved but we know what got played
    g.maps.forEach((m, i) => { html += mapCard({ map: m.map }, i, null, before, A, B, g) })
  }
  $('gd-maps').innerHTML = html

  //teams
  $('gd-teams').innerHTML = teamCard(A, g, st) + teamCard(B, g, st)

  // pool
  $('gd-pool').innerHTML = poolTable(v, before, A, B, g)
  $('gd-pool-note').textContent = g.played ? 'This season, before this game' : 'This season'

  // players table (same one as stats page)
  showMatchupTable(g, st, 'gd-players')

  // notes only work on real games
  $('gd-notes-box').classList.toggle('hidden', !!g.fake)
  if (!g.fake) {
    let list = notesForGame(g)
    $('gd-notes').innerHTML = list.length ? list.map(n => noteHtml(n, n.series == g.key)).join('') : '<p class="grey">No notes for this game yet.</p>'
  }
}

function vetoHtml(v, st, A, B) {
  let html = '<ol class="veto-steps">'
  for (let s of v.steps) {
    let code = vetoCode(v, s.team) || s.team
    if (s.act == 'side') {
      html += `<li><b>${clean(code)}</b> chose <b>${clean(s.side)}</b> on ${clean(s.map)}${s.decider ? ' (decider)' : ''}</li>`
      continue
    }
    let rec = recordText(teamOnMap(st, code, s.map))
    html += `<li><span class="${s.act}">${s.act == 'ban' ? 'Ban' : 'Pick'}</span>: <b>${clean(code)}</b> ${s.act == 'ban' ? 'banned' : 'picked'} <b>${clean(s.map)}</b>`
    html += ` <span class="small">(${clean(code)} on it this season: ${rec ? clean(rec) : 'not played'})</span></li>`
  }
  html += '</ol>'
  let maps = v.maps.map((m, i) => `Map ${i + 1}: <b>${clean(m.map)}</b>${m.decider && !m.pickedBy ? ' (decider)' : ''}`).join(' - ')
  if (maps) html += '<p>' + maps + '</p>'
  if (v.code) html += `<p class="small">Veto code ${clean(v.code)}</p>`
  // wrong veto for this game?
  let codes = v.names.map(n => vetoCode(v, n)).filter(Boolean)
  if (codes.length == 2 && !(codes.includes(A) && codes.includes(B))) html += `<p class="error">This veto is for ${clean(codes.join(' vs '))}, not ${clean(A)} vs ${clean(B)}.</p>`
  return html
}

function mapCard(mp, i, v, st, A, B, g) {
  let html = '<div class="map-card">'
  let picker = v && mp.pickedBy ? vetoCode(v, mp.pickedBy) || mp.pickedBy : null
  html += `<h2>Map ${i + 1} - ${clean(mp.map)}</h2>`
  html += '<div class="sides small">'
  html += picker ? `<b>${clean(picker)}</b> pick` : (v ? '<b>Decider</b>' : '')
  if (mp.attack && mp.defense) html += ` - ${clean(mp.defense)} start on Defense, ${clean(mp.attack)} on Attack`
  else if (mp.chooser) html += ` - ${clean(vetoCode(v, mp.chooser) || mp.chooser)} chose ${clean(mp.chose)}`
  // final score if its done
  let played = g.played ? g.maps.find(m => m.map == mp.map) : null
  if (played) html += ` - <b>Final ${clean(g.a)} ${played.a}-${played.b} ${clean(g.b)}</b>`
  html += '</div>'
  if (g.played) html += '<p class="small">Numbers below are from before this game.</p>'

  // both teams on this map
  html += '<ul>'
  for (let code of [A, B]) {
    let res = teamOnMap(st, code, mp.map)
    if (res.length == 0) { html += `<li><b>${clean(code)}</b> haven't played ${clean(mp.map)} this season.</li>`; continue }
    html += `<li><b>${clean(code)}</b> on ${clean(mp.map)}: <b>${clean(recordText(res))}</b> - `
    html += res.map(r => `${r.won ? 'W' : 'L'} ${r.us}-${r.them} vs ${clean(r.opp)}`).join(', ') + '</li>'
  }
  if (picker && (picker == A || picker == B)) {
    let res = teamOnMap(st, picker, mp.map)
    if (res.length) {
      let w = res.filter(r => r.won).length
      if (w == res.length) html += `<li>${clean(picker)} have won every time on their pick (${w}-0).</li>`
      else if (w == 0) html += `<li>${clean(picker)} picked it even though they're 0-${res.length} on it.</li>`
    } else html += `<li>${clean(picker)} picked a map they haven't played yet this season.</li>`
  }

  // map overall
  let all = mapGames(st, mp.map)
  // console.log('map', mp.map, all.length)
  if (all.length) {
    let ot = all.filter(x => x.m.a + x.m.b > 24).length
    let close = all.filter(x => Math.abs(x.m.a - x.m.b) <= 2).length
    let rounds = all.reduce((n, x) => n + x.m.a + x.m.b, 0) / all.length
    html += `<li>Played <b>${all.length}</b> time${all.length == 1 ? '' : 's'} this season, ${oneDecimal(rounds)} rounds on average${ot ? ', ' + ot + ' went to OT' : ''}${close ? ', ' + close + ' decided by 2 or less' : ''}.</li>`
    let big = null
    for (let x of all) for (let id in (x.m.k || {})) if (!big || x.m.k[id] > big.k) big = { k: x.m.k[id], id: id, g: x.g, m: x.m }
    if (big) {
      let tm = big.g.side ? big.g.side[big.id] : ''
      let opp = big.g.a == tm ? big.g.b : big.g.a
      html += `<li>Most kills on ${clean(mp.map)} this season: <b>${clean(playerName(big.id))}</b> (${clean(tm || '')}), ${big.k} vs ${clean(opp)}.</li>`
    }
  } else {
    html += `<li>Nobody has played ${clean(mp.map)} yet this season.</li>`
  }
  // TODO maybe show this per region
  let hist = vetoHistory(mp.map)
  if (hist.total > 1) html += `<li>In the ${hist.total} saved vetoes: picked ${hist.picks}, banned ${hist.bans}, decider ${hist.decider}.</li>`
  html += '</ul>'

  // players
  let list = playersOnMap(st, [A, B], mp.map)
  list.sort((x, y) => (x.team == A ? 0 : 1) - (y.team == A ? 0 : 1) || y.k / y.maps - x.k / x.maps)
  if (list.length) {
    html += '<div class="table-wrap"><table><thead><tr><th>Player</th><th>Team</th><th class="num">Maps</th><th class="num">W-L</th><th class="num">Kills / map</th><th class="num">Best</th><th class="num">Assists / map</th><th class="num">First bloods / map</th></tr></thead><tbody>'
    for (let p of list) {
      html += `<tr><td class="bold">${clean(p.name)}</td><td>${teamTag(p.team, g.season)}</td><td class="num">${p.maps}</td><td class="num">${p.won}-${p.maps - p.won}</td>`
      html += `<td class="num">${oneDecimal(p.k / p.maps)}</td><td class="num">${p.best}</td>`
      html += `<td class="num">${p.withS ? oneDecimal(p.a / p.withS) : '-'}</td><td class="num">${p.withS ? oneDecimal(p.fb / p.withS) : '-'}</td></tr>`
    }
    html += '</tbody></table></div>'
  } else {
    html += `<p class="small">No player numbers on ${clean(mp.map)} for these teams yet.</p>`
  }
  html += '</div>'
  return html
}

function poolTable(v, st, A, B, g) {
  let region = g.region || 'NA'
  let lq = (window.PCMT_LQ_DATA || {})[region] || {}
  let maps = (lq.maps || []).slice()
  for (let x of st.mapRows) if (!maps.includes(x.m.map)) maps.push(x.m.map)
  if (v) for (let s of v.steps) if (!maps.includes(s.map)) maps.push(s.map)

  let html = `<thead><tr><th>Map</th><th>Veto</th><th class="num">${clean(A)}</th><th class="num">${clean(B)}</th><th class="num">Played this season</th></tr></thead><tbody>`
  for (let map of maps) {
    let status = ''
    let cls = ''
    if (v) {
      let ban = v.bans.find(b => b.map.toLowerCase() == map.toLowerCase())
      let idx = v.maps.findIndex(m => m.map.toLowerCase() == map.toLowerCase())
      if (ban) { status = 'Banned by ' + (vetoCode(v, ban.team) || ban.team); cls = 'gd-banned' }
      if (idx >= 0) {
        let mp = v.maps[idx]
        status = 'Map ' + (idx + 1) + (mp.pickedBy ? ', ' + (vetoCode(v, mp.pickedBy) || mp.pickedBy) + ' pick' : ', decider')
        cls = 'gd-played'
      }
    }
    let a = recordText(teamOnMap(st, A, map))
    let b = recordText(teamOnMap(st, B, map))
    html += `<tr class="${cls}"><td>${clean(map)}</td><td>${clean(status)}</td><td class="num">${a ? clean(a) : '-'}</td><td class="num">${b ? clean(b) : '-'}</td><td class="num">${mapGames(st, map).length}</td></tr>`
  }
  html += '</tbody>'
  return html
}


// ----- buttons -----

function setupGameDay() {
  $('gd-game').addEventListener('change', () => {
    let key = $('gd-game').value
    if (!key) return
    pickGdGame(key)
    editingVeto = false
    showGameDay()
  })
  function teamsPicked() {
    let a = $('gd-a').value, b = $('gd-b').value
    gdTeams = [a || null, b || null]
    // if theres a real game between them use that
    let found = null
    if (a && b) {
      let list = seasonGames(currentSeason).filter(x => (x.a == a && x.b == b) || (x.a == b && x.b == a))
      found = list.find(x => !x.played && x.start > Date.now() - 4 * 3600000) || list[list.length - 1]
    }
    if (found) pickGdGame(found.key)
    else gdKey = a && b ? 'custom|' + [a, b].sort().join('|') : null
    editingVeto = false
    showGameDay()
  }
  $('gd-a').addEventListener('change', teamsPicked)
  $('gd-b').addEventListener('change', teamsPicked)

  $('gd-veto-edit').addEventListener('click', () => {
    editingVeto = true
    $('gd-veto-text').value = vetos[gdKey] ? vetos[gdKey].body : ''
    $('gd-veto-msg').textContent = ''
    $('gd-veto-form').classList.remove('hidden')
    $('gd-veto-text').focus()
  })
  $('gd-veto-cancel').addEventListener('click', () => {
    editingVeto = false
    $('gd-veto-form').classList.add('hidden')
  })
  $('gd-veto-clear').addEventListener('click', async () => {
    try {
      await saveVeto(gdKey, '')
      editingVeto = false
      showMessage('Veto removed.')
      showGameDay()
    } catch (err) {
      $('gd-veto-msg').className = 'error'
      $('gd-veto-msg').textContent = 'Could not remove it: ' + err.message
    }
  })
  $('gd-veto-save').addEventListener('click', async () => {
    let text = $('gd-veto-text').value.trim()
    if (!text) { $('gd-veto-msg').className = 'error'; $('gd-veto-msg').textContent = 'Paste the veto first.'; return }
    let v = parseVeto(text)
    if (v.steps.length == 0) { $('gd-veto-msg').className = 'error'; $('gd-veto-msg').textContent = 'couldnt find any bans or picks in that??'; return }
    // no teams picked? just use the veto ones
    let codes = v.names.map(n => vetoCode(v, n))
    if ((!gdTeams[0] || !gdTeams[1]) && codes[0] && codes[1]) {
      $('gd-a').value = codes[0]
      $('gd-b').value = codes[1]
      let list = seasonGames(currentSeason).filter(x => (x.a == codes[0] && x.b == codes[1]) || (x.a == codes[1] && x.b == codes[0]))
      let found = list.find(x => !x.played && x.start > Date.now() - 4 * 3600000) || list[list.length - 1]
      if (found) pickGdGame(found.key)
      else { gdTeams = codes; gdKey = 'custom|' + codes.slice().sort().join('|') }
    }
    try {
      await saveVeto(gdKey, text)
      editingVeto = false
      showMessage('Veto saved. Maps: ' + v.maps.map(m => m.map).join(', '))
      showGameDay()
    } catch (err) {
      $('gd-veto-msg').className = 'error'
      $('gd-veto-msg').textContent = 'Could not save: ' + err.message
    }
  })
  $('gd-add-note').addEventListener('click', () => {
    let g = gdGame()
    if (!g.fake) openNotes(g.key)
  })
}
