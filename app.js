'use strict'
const endpoint = 'https://dlmm.datapi.meteora.ag/pools?page=1&page_size=100&sort_by=volume_24h:desc'
const cacheKey = 'arus.dlmm.v1'
const $ = id => document.getElementById(id)
const fields = {name:'Pair', tvl:'TVL', volume:'Volume 24j', fee:'Fee 24j', ratio:'Fee/TVL', apr:'APR est.'}
const usd = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2})
const money = n => n === null ? '—' : usd.format(n)
const percent = n => n === null ? '—' : n > 0 && n < 0.0001 ? '<0.0001%' : Number(n.toFixed(4))+'%'
const positive = n => Number.isFinite(n) && n >= 0 ? n : null
const write = (id, value) => { $(id).textContent = value }
function node(tag, text) {
  const element = document.createElement(tag)
  if (text !== undefined) element.textContent = text
  return element
}

let pools = []
let selected = ''
let sortKey = 'volume'
let direction = -1
let updated = 0
let retryAt = 0
let failures = 0
let busy = false
let problem = ''
let noteUntil = 0

function normalize(data) {
  if (!Array.isArray(data)) throw Error()
  const records = new Map()
  for (const p of data.slice(0,100)) {
    if (!p || typeof p.name !== 'string' || !p.name.trim() ||
        typeof p.address !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(p.address)) continue
    const tvl = positive(p.tvl)
    const fee = positive(p.fees?.['24h'])
    const volume = positive(p.volume?.['24h'])
    if (tvl === null || volume === null) continue
    const ratio = tvl > 0 && fee !== null ? positive(fee/tvl*100) : null
    records.set(p.address,{
      id:p.address, name:p.name.slice(0,80), tvl, fee, volume, ratio,
      apr:ratio === null ? null : positive(ratio*365),
      active:p.is_blacklisted === false && tvl > 0 && volume > 0,
      price:positive(p.current_price)
    })
  }
  if (!records.size) throw Error()
  return [...records.values()]
}

function detail(pool, candidate) {
  write('category',pool ? candidate ? 'Kandidat' : 'Di luar filter' : '')
  write('pair',pool?.name || 'Pilih pool')
  write('pool',pool?.id || '')
  write('spot',priceText(pool?.price))
  const metrics = pool ? [['TVL',money(pool.tvl)],['Volume 24j',money(pool.volume)],
    ['Fee 24j',money(pool.fee)],['Fee/TVL',percent(pool.ratio)],['APR est.',percent(pool.apr)]] : []
  $('metrics').replaceChildren(...metrics.map(([key,value])=>{
    const item = node('div')
    item.append(node('small',key),node('b',value))
    return item
  }))
  showChart(pool)
  paperPanel()
}

function headers() {
  $('columns').replaceChildren(...Object.entries(fields).map(([key,label])=>{
    const cell = node('th')
    const current = sortKey === key
    cell.setAttribute('aria-sort',current ? direction === 1 ? 'ascending' : 'descending' : 'none')
    const button = node('button',label+(current ? direction === 1 ? ' ↑' : ' ↓' : ''))
    button.onclick = ()=>{
      direction = current ? -direction : key === 'name' ? 1 : -1
      sortKey = key
      headers()
      render()
      $('columns').children[Object.keys(fields).indexOf(key)].firstChild.focus()
    }
    cell.append(button)
    return cell
  }))
}

function compare(a,b) {
  if (sortKey === 'name') return direction*a.name.localeCompare(b.name)
  const x = a[sortKey], y = b[sortKey]
  if (x === null || y === null) return Number(x===null)-Number(y===null)
  return (x-y)*direction
}

function render() {
  const minTVL = Math.max(0,Number($('tvl').value))
  const minRatio = Math.max(0,Number($('ratio').value))
  const query = $('query').value.trim().toLowerCase()
  const active = pools.filter(p=>p.active && p.tvl >= minTVL)
  const candidates = new Set(active.filter(p=>p.ratio !== null && p.ratio >= minRatio))
  const visible = pools.filter(p=>p.name.toLowerCase().includes(query) && p.tvl >= minTVL &&
    (!minRatio || p.ratio >= minRatio)).sort(compare)
  write('incoming',pools.length || '—')
  write('active',pools.length ? active.length : '—')
  write('candidates',pools.length ? candidates.size : '—')
  write('count',visible.length+' / '+pools.length)
  $('empty').hidden = !!visible.length
  write('empty',pools.length ? 'Tidak ada hasil. Coba Semua.' : problem ? 'Belum ada data.' : 'Mengambil data Meteora…')
  const chosen = pools.find(p=>p.id===selected) || visible[0] || pools[0]
  selected = chosen?.id || ''
  detail(chosen,candidates.has(chosen))
  const rows = visible.map(p=>{
    const row = node('tr')
    row.classList.toggle('selected',p===chosen)
    const pair = node('td')
    const button = node('button',p.name)
    button.append(node('small',p.id.slice(0,4)+'…'+p.id.slice(-4)))
    button.title = p.name+' · '+p.id
    pair.append(button)
    row.append(pair,node('td',money(p.tvl)),node('td',money(p.volume)),node('td',money(p.fee)),
      node('td',percent(p.ratio)),node('td',percent(p.apr)))
    if (candidates.has(p)) row.children[4].className = 'yield'
    row.onclick = ()=>{
      selected = p.id
      document.querySelector('#rows .selected')?.classList.remove('selected')
      row.classList.add('selected')
      detail(p,candidates.has(p))
      window.scrollTo(0,0)
    }
    return row
  })
  $('rows').replaceChildren(...rows)
}

function save(data) {
  try {
    sessionStorage.setItem(cacheKey,JSON.stringify({data,updated,retryAt,failures,problem}))
  } catch {}
}

let cached = []
function restore() {
  try {
    const entry = JSON.parse(sessionStorage.getItem(cacheKey))
    if (!entry || !Number.isFinite(entry.updated) || entry.updated > Date.now()) return
    if (entry.updated && Date.now()-entry.updated < 86400000) {
      pools = normalize(entry.data)
      cached = entry.data
      updated = entry.updated
    }
    retryAt = Number(entry.retryAt) || 0
    failures = Number(entry.failures) || 0
    problem = entry.problem || ''
  } catch {}
}

function status() {
  const now = Date.now()
  const live = isLive()
  if ($('state').classList.contains('live')!==!!live) renderAlerts()
  $('state').classList.toggle('live',!!live)
  write('state',live ? 'Live' : updated ? 'Basi' : busy ? 'Memuat' : 'Offline')
  write('stamp',updated ? new Date(updated).toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB' : '—')
  const remaining = Math.max(0,Math.ceil((Math.max(retryAt,apiPause)-now)/1000))
  let message = ''
  if (busy && updated) message = 'Memperbarui data…'
  else if (problem) message = problem+' · Coba lagi dalam '+remaining+' dtk'
  else if (apiPause > now) message = 'Batas API · Coba lagi dalam '+remaining+' dtk'
  else if (noteUntil > now) message = 'Cache aktif · Perbarui lagi dalam '+Math.max(0,Math.ceil((updated+30000-now)/1000))+' dtk'
  else if (updated && !live) message = 'Data basi · Menunggu pembaruan'
  $('notice').hidden = !message
  write('notice',message)
  $('refresh').disabled = busy
}

async function refresh(manual=false) {
  if (busy || document.hidden) return
  const now = Date.now()
  if (now < Math.max(retryAt,apiPause) || now-updated < (manual ? 30000 : 60000)) {
    if (manual) noteUntil = now+3000
    status()
    return
  }
  busy = true
  noteUntil = 0
  status()
  const controller = new AbortController()
  const timer = setTimeout(()=>controller.abort(),12000)
  let limited = false
  let wait = 0
  try {
    const response = await fetch(endpoint,{signal:controller.signal,credentials:'omit',cache:'no-store',redirect:'error'})
    if (!response.ok) {
      limited = response.status === 429
      const after = response.headers.get('Retry-After')
      if (after) wait = /^\d+$/.test(after) ? Number(after)*1000 : Date.parse(after)-Date.now()
      throw Error()
    }
    const {data} = await response.json()
    paperTick()
    pools = normalize(data)
    cached = data.slice(0,100).filter(Boolean).map(({name,address,tvl,volume,fees,current_price,is_blacklisted})=>
      ({name,address,tvl,volume,fees,current_price,is_blacklisted}))
    updated = Date.now()
    failures = retryAt = 0
    problem = ''
  } catch {
    paperTick()
    failures++
    const backoff = Math.min(900000,60000 * 2**Math.min(failures-1,4))
    retryAt = Date.now()+Math.max(backoff,wait || 0)
    if (limited) apiPause = Math.max(apiPause,retryAt)
    problem = limited ? 'Batas API (429)' : 'Meteora tidak tersedia'
  } finally {
    clearTimeout(timer)
    busy = false
    save(cached)
    if (currentPool && quote(selected)) currentPool = quote(selected)
    if (!problem) onQuotes()
    else renderAlerts()
    render()
    status()
  }
}

for (const id of ['query','tvl','ratio']) $(id).oninput = render
$('clear').onclick = ()=>{
  $('query').value = ''
  $('tvl').value = $('ratio').value = '0'
  render()
}
$('refresh').onclick = ()=>refresh(true)
document.addEventListener('keydown',e=>{
  if ($('connection').open || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
  if (e.key === 'Escape') {
    $('query').value = ''
    document.activeElement.blur()
    render()
  } else if (e.target.tagName !== 'INPUT') {
    if (e.key === '/') {
      e.preventDefault()
      $('query').focus()
    } else if (e.key.toLowerCase() === 'r') refresh(true)
  }
})
document.addEventListener('visibilitychange',()=>refresh())
restore()
initWatch()
initPaper()
initChart()
headers()
render()
refresh()
setInterval(()=>{
  if (!document.hidden) {
    status()
    paperTick()
    watchTick()
    loadCandles()
    if (Date.now() >= Math.max(updated+60000,retryAt,apiPause)) refresh()
  }
},1000)
