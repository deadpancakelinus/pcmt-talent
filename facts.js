// records for the facts sheet
// three kinds of rows:
//   games  = one row per player per series (Bo3 / Bo5). from data.js (has KAST + first kills) and series-stats.js
//   maps   = one row per player per map (kills only, thats all PCMT.gg gives per map)
//   seasons = one row per player per season (season averages, every season back to S1) from trumps-cards.js
// NA and EMEA are always kept seperate

let recs = null

// "nas3" / "s3-na" -> "NA S3"
function seasonLabel(id) {
  let m = /^(na|emea)s(\d+)$/i.exec(id) || []
  if (m[1]) return m[1].toUpperCase() + ' S' + m[2]
  m = /^s(\d+)-(na|emea)$/i.exec(id) || []
  if (m[1]) return m[2].toUpperCase() + ' S' + m[1]
  return id
}

// so seasons sort newest first
function seasonNumber(label) {
  return parseInt((/S(\d+)/.exec(label) || [])[1]) || 0
}

function regionOf(label) {
  return label.startsWith('EMEA') ? 'EMEA' : 'NA'
}

function buildRecords() {
  let gamesRows = []
  let mapRows = []
  let seasonRows = []
  let done = {} // urls we already have from data.js

  // data.js first because it has more stats
  for (let g of games) {
    if (!g.played) continue
    done[g.url] = true
    let label = seasonLabel(g.season)
    let region = regionOf(label)
    let bo = g.bo || (Math.max(g.score[0], g.score[1]) >= 3 ? 5 : 3)
    for (let id in g.stats) {
      let v = g.stats[id]
      let tm = g.side[id]
      let opp = tm == g.a ? g.b : g.a
      let score = tm == g.a ? g.score : [g.score[1], g.score[0]]
      gamesRows.push({ name: playerName(id), team: tm, opp: opp, region: region, season: label, bo: bo, date: g.start, score: score,
        k: v[0], d: v[1], a: v[2], fk: v[3], acs: v[4], kast: v[5], adr: v[6], rt: v[7], maps: g.maps.length })
    }
    for (let m of g.maps) {
      for (let id in (m.k || {})) {
        let tm = g.side[id]
        let mine = tm == g.a ? m.a : m.b
        let theirs = tm == g.a ? m.b : m.a
        mapRows.push({ name: playerName(id), team: tm, opp: tm == g.a ? g.b : g.a, region: region, season: label, date: g.start, map: m.map,
          k: m.k[id], mine: mine, theirs: theirs, rounds: m.a + m.b })
      }
    }
  }

  // older series from series-stats.js (kills, deaths, assists, ACS)
  let ss = window.PCMT_SERIES_STATS || {}
  for (let url in ss) {
    if (done[url]) continue
    let s = ss[url]
    let label = seasonLabel(seasonFromUrl(url))
    let region = regionOf(label)
    let bo = Math.max(s.score[0], s.score[1]) >= 3 ? 5 : 3
    let date = Date.parse(((/(\d{4}-\d{2}-\d{2})$/.exec(url) || [])[1] || '') + 'T12:00:00Z') || 0
    for (let code in s.teams) {
      let opp = code == s.a ? s.b : s.a
      let score = code == s.a ? s.score : [s.score[1], s.score[0]]
      for (let p of s.teams[code]) {
        gamesRows.push({ name: p.name, team: code, opp: opp, region: region, season: label, bo: bo, date: date, score: score,
          k: p.k, d: p.d, a: p.a, fk: null, acs: p.acs, kast: null, adr: null, rt: null, maps: score[0] + score[1] })
      }
    }
  }

  // season averages, every season
  let cards = window.PCMT_TRUMPS_CARDS || {}
  for (let s of window.PCMT_TRUMPS_SEASONS || []) {
    let label = seasonLabel(s.id)
    let list = cards[s.id] || []
    let most = 0
    for (let c of list) most = Math.max(most, c.maps)
    let min = Math.max(3, Math.round(most * 0.4)) // need enough maps to count
    for (let c of list) {
      seasonRows.push({ name: c.name, team: c.team || 'sub', region: s.region.toUpperCase(), season: label, maps: c.maps, enough: c.maps >= min, min: min,
        acs: c.acs, kast: c.kast, toxic: c.toxic, hs: c.hs, deaths: c.deaths, assists: c.assists, dpr: c.dpr })
    }
  }

  recs = { games: gamesRows, maps: mapRows, seasons: seasonRows }
}

// one top 3 list
// rows = the rows, value = function giving the number, show = how to print it, extra = the detail text
function recordList(title, rows, value, show, extra, lowIsBest) {
  let list = rows.filter(r => value(r) != null && !isNaN(value(r)))
  list.sort((x, y) => lowIsBest ? value(x) - value(y) : value(y) - value(x))
  let html = `<div class="rec-list"><h3>${clean(title)}</h3>`
  if (list.length == 0) {
    html += '<p class="small">No data for this.</p></div>'
    return html
  }
  html += '<table><tbody>'
  list.slice(0, 3).forEach((r, i) => {
    html += `<tr><td class="num">${i + 1}</td><td class="bold">${clean(r.name)} <span class="small">${clean(r.team)}</span></td><td class="num bold">${clean(show(value(r)))}</td><td class="small">${clean(extra(r))}</td></tr>`
  })
  html += '</tbody></table></div>'
  return html
}

function seriesText(r) {
  return 'vs ' + r.opp + ' (' + (r.score[0] > r.score[1] ? 'W ' : 'L ') + r.score.join('-') + '), ' + r.season + (r.date ? ', ' + shortDate(r.date) : '')
}

// draws all the record lists
function showRecordLists(region, season, search) {
  if (!recs) buildRecords()
  let words = simple(search).split(/\s+/).filter(Boolean)
  function keep(r) {
    if (r.region != region) return false
    if (season && r.season != season) return false
    if (words.length) {
      let text = simple([r.name, r.team, r.opp, r.map, r.season].join(' '))
      if (!words.every(w => text.includes(w))) return false
    }
    return true
  }
  let g = recs.games.filter(keep)
  let m = recs.maps.filter(keep)
  let s = recs.seasons.filter(keep)
  let html = ''

  // per game (series), Bo3 and Bo5 seperate
  for (let bo of [3, 5]) {
    let rows = g.filter(r => r.bo == bo)
    let seasonsHere = [...new Set(rows.map(r => r.season))].sort()
    html += `<div class="box"><div class="box-title"><h2>Most in a Bo${bo} series</h2><span class="small">${rows.length ? 'from ' + seasonsHere.join(', ') : ''}</span></div>`
    if (rows.length == 0) {
      html += `<p class="grey">No Bo${bo} series on record ${season ? 'in ' + clean(season) : 'for ' + region} yet.</p></div>`
      continue
    }
    html += '<div class="rec-grid">'
    html += recordList('Most kills', rows, r => r.k, x => x, seriesText)
    html += recordList('Highest ACS', rows, r => r.acs, x => x, seriesText)
    html += recordList('Highest KAST', rows, r => r.kast, x => x + '%', seriesText)
    html += recordList('Most deaths', rows, r => r.d, x => x, seriesText)
    html += recordList('Most assists', rows, r => r.a, x => x, seriesText)
    html += recordList('Most first kills', rows, r => r.fk, x => x, seriesText)
    html += recordList('Best K/D (15+ kills)', rows.filter(r => r.k >= 15 && r.d > 0), r => r.k / r.d, x => x.toFixed(2), r => r.k + '/' + r.d + ' ' + seriesText(r))
    html += recordList('Highest ADR', rows, r => r.adr, x => Math.round(x), seriesText)
    html += '</div><p class="small">KAST, first kills and ADR only go back as far as data.js (the rest go back to every series with a box score).</p></div>'
  }

  // per map
  html += '<div class="box"><div class="box-title"><h2>Single map</h2></div><div class="rec-grid">'
  html += recordList('Most kills on a map', m, r => r.k, x => x, r => r.map + ' vs ' + r.opp + ' (' + r.mine + '-' + r.theirs + '), ' + r.season)
  // maps themselves (one row per map, not per player)
  let seenMap = {}
  let mapList = []
  for (let r of m) {
    let key = r.date + r.map + [r.team, r.opp].sort().join()
    if (seenMap[key]) continue
    seenMap[key] = true
    // name the teams here, not a player
    let winner = r.mine > r.theirs ? r.team : r.opp
    let loser = r.mine > r.theirs ? r.opp : r.team
    mapList.push(Object.assign({}, r, { name: winner + ' over ' + loser, team: '', high: Math.max(r.mine, r.theirs), low: Math.min(r.mine, r.theirs) }))
  }
  html += recordList('Longest maps (rounds)', mapList, r => r.rounds, x => x, r => r.high + '-' + r.low + ' on ' + r.map + ', ' + r.season)
  html += recordList('Biggest map wins', mapList, r => r.high - r.low, x => '+' + x, r => r.high + '-' + r.low + ' on ' + r.map + ', ' + r.season)
  html += '</div><p class="small">PCMT.gg only gives kills per map, so map records are kills and scores.</p></div>'

  // whole season averages
  // all time needs 10+ maps too, otherwise someone with 3 maps this season tops everything
  let enough = s.filter(r => r.enough && (season || r.maps >= 10))
  let seasonText = r => r.season + ', ' + r.maps + ' maps'
  html += `<div class="box"><div class="box-title"><h2>Best seasons (averages)</h2><span class="small">${season ? 'needs about 40% of the most maps anyone played that season' : 'needs 10+ maps in the season'}</span></div><div class="rec-grid">`
  html += recordList('Highest ACS', enough, r => r.acs, x => x, seasonText)
  html += recordList('Highest KAST', enough, r => r.kast, x => x + '%', seasonText)
  html += recordList('Highest Toxic rating', enough, r => r.toxic, x => x.toFixed(2), seasonText)
  html += recordList('Highest headshot %', enough, r => r.hs, x => x + '%', seasonText)
  html += recordList('Most deaths per map', enough, r => r.deaths, x => x, seasonText)
  html += recordList('Most assists per map', enough, r => r.assists, x => x, seasonText)
  html += recordList('Fewest deaths per round', enough, r => r.dpr, x => x.toFixed(2), seasonText, true)
  html += recordList('Most maps played', s, r => r.maps, x => x, r => r.season)
  html += '</div></div>'
  return html
}
