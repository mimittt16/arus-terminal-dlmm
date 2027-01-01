'use strict'
let order = null
let cash = 1000
let amount = 100
let portion = 100
let alerts = []
const alertKey = 'arus.paper.alerts.v1'

function isLive() {
  return updated && !problem && Date.now()-updated<90000
}

function quote(id) {
  return pools.find(p=>p.id===id && p.price>0)
}

function historyItem(text) {
  $('history').prepend(node('li',clock(Date.now())+' · '+text))
  write('message',text)
}

function place() {
  const pool = quote(selected)
  if (order || !pool || !bands || !isLive() || cash<amount || !pool.active) return
  if (pool.price<=bands.SL || pool.price>=bands.TP) {
    write('message','Harga di luar TP/SL. Atur ulang garis.')
    return
  }
  cash -= amount
  order = {
    id:selected,name:pool.name,principal:amount,levels:{...bands},
    direction:Math.sign(bands.Entry-pool.price),fee:0,mark:pool.price
  }
  if (order.direction) historyItem('Menunggu entry '+pool.name+' · '+money(amount))
  else fill(pool)
  paperPanel()
}

function fill(pool) {
  order.direction = 0
  order.entry = pool.price
  order.levels.Entry = pool.price
  order.rate = pool.ratio || 0
  order.since = Date.now()
  historyItem('Buka '+pool.name+' · '+money(order.principal)+' @ '+priceText(pool.price))
}

// Credit only the elapsed portion of the most recent fresh quote.
function accrue(until) {
  if (!order?.entry) return
  const elapsed = Math.max(0,until-order.since)
  order.fee += order.principal*order.rate/100*elapsed/86400000
  order.since = Math.max(order.since,until)
}

function value() {
  return order.principal*Math.sqrt(order.mark/order.entry)+order.fee
}

function exit(percentOut,reason) {
  if (!order?.entry || !isLive() || !quote(order.id)) return
  accrue(Date.now())
  const fraction = percentOut/100
  const proceeds = value()*fraction
  cash += proceeds
  historyItem(reason+' '+order.name+' · '+percentOut+'% · '+money(proceeds)+' · PnL '+money(proceeds-order.principal*fraction))
  order.principal *= 1-fraction
  order.fee *= 1-fraction
  if (percentOut===100) {
    const same = order.id===selected
    order = null
    if (same) {
      drag = null
      setBands()
      draw()
    }
  }
  paperPanel()
}

function onQuotes() {
  checkAlerts()
  if (!order) return
  const pool = quote(order.id)
  if (!pool) return
  order.mark = pool.price
  const {SL,TP,Entry} = order.levels
  if (!order.entry) {
    if ((pool.price-Entry)*order.direction<0) return
    if (pool.price<=SL || pool.price>=TP || !pool.active) {
      cancelOrder()
      return
    }
    fill(pool)
    if (selected===order.id) setBands()
  }
  order.rate = pool.ratio || 0
  order.since = updated
  if (pool.price>=TP || pool.price<=SL) exit(100,pool.price>=TP?'TP':'SL')
}

function cancelOrder() {
  if (!order || order.entry) return
  cash += order.principal
  historyItem('Batal · '+order.name+' · '+money(order.principal))
  order = null
  paperPanel()
}

function paperTick() {
  if (order?.entry && quote(order.id) && !problem) accrue(Math.min(Date.now(),updated+90000))
  paperPanel()
}

function paperPanel() {
  const same = order?.id===selected
  const available = order && quote(order.id) && isLive()
  const pending = order && !order.entry
  write('cash',money(cash))
  write('activePair',currentPool ? currentPool.name+' · …'+selected.slice(-5) : '—')
  write('holding',order ? (pending?'Reservasi ':'LP ')+order.name+' …'+order.id.slice(-5) : 'Posisi LP')
  write('principal',order ? money(order.principal) : '—')
  write('earned',order?.entry ? '$'+order.fee.toFixed(7) : '—')
  write('profit',order?.entry ? money(value()-order.principal)+(available?'':' · Basi') : '—')
  write('open',(bands && bands.Entry!==currentPool?.price?'Pesan entry':'Buka LP')+' paper · '+money(amount))
  write('close','Keluar paper · '+portion+'%')
  $('open').disabled = !!order || !isLive() || !currentPool?.active || !currentPool.price || cash<amount
  $('close').disabled = !same || !available || !order?.entry
  $('cancel').hidden = !pending
  $('focusPool').hidden = !order || same || !quote(order.id)
  write('details',order ? [
    order.name+' · …'+order.id.slice(-5),
    available ? pending?'Menunggu entry':'Aktif' : 'Harga belum tersedia · simulasi dijeda',
    'Entry '+priceText(order.levels.Entry),
    'TP '+priceText(order.levels.TP)+' · SL '+priceText(order.levels.SL),
    'Harga terakhir '+priceText(order.mark),
    'Nilai '+(pending?'—':money(value()))
  ].join('\n') : 'Belum ada posisi atau order aktif.')
}

function readAlerts() {
  try {
    const list = JSON.parse(localStorage.getItem(alertKey) || '[]')
    if (Array.isArray(list)) alerts = list.filter(a=>a && typeof a.id==='string' &&
      typeof a.name==='string' && Number.isFinite(a.price) && a.price>0 && ['up','down'].includes(a.side))
  } catch { write('feedback','Penyimpanan lokal tidak tersedia.') }
}

function saveAlerts() {
  try { localStorage.setItem(alertKey,JSON.stringify(alerts)) }
  catch { write('feedback','Alert hanya tersedia dalam memori tab ini.') }
  renderAlerts()
}

function renderAlerts() {
  const hits = alerts.filter(a=>a.hit)
  $('triggered').hidden = !hits.length
  write('triggered',hits.map(a=>'Alert '+a.name+' …'+a.id.slice(-5)+' · '+priceText(a.hit)+' Y/X').join(' | '))
  $('alerts').replaceChildren(...alerts.map(a=>{
    const status = a.hit ? 'Terpicu' : quote(a.id) && isLive() ? 'Aktif' : 'Dijeda'
    const row = node('div',status+' · '+a.name+' …'+a.id.slice(-5)+(a.side==='up'?' ≥ ':' ≤ ')+priceText(a.price))
    const remove = node('button','Hapus')
    remove.onclick = ()=>{
      alerts = alerts.filter(item=>item!==a)
      saveAlerts()
    }
    row.append(remove)
    return row
  }))
}

function checkAlerts() {
  let changed = false
  for (const a of alerts) {
    const pool = quote(a.id)
    if (!a.hit && pool && isLive() && (a.side==='up'?pool.price>=a.price:pool.price<=a.price)) {
      a.hit = pool.price
      changed = true
    }
  }
  if (changed) saveAlerts()
  else renderAlerts()
}

function initPaper() {
  readAlerts()
  checkAlerts()
  window.addEventListener('storage',event=>{
    if (event.key===alertKey || !event.key) {
      readAlerts()
      renderAlerts()
    }
  })
  $('add').onclick = ()=>{
    const price = $('target').valueAsNumber
    if (!currentPool || !(price>0) || !Number.isFinite(price)) {
      write('feedback','Pilih pool dan isi harga positif.')
      return
    }
    write('feedback','')
    alerts.push({id:selected,name:currentPool.name,side:$('side').value,price})
    $('target').value = ''
    saveAlerts()
    checkAlerts()
  }
  $('focusPool').onclick = ()=>{
    if (order && quote(order.id)) {
      selected = order.id
      render()
      window.scrollTo(0,0)
    }
  }
  for (const id of ['tabs','sizes','parts']) {
    $(id).onclick = e=>{
      if (e.target.tagName!=='BUTTON') return
      for (const button of $(id).children) {
        const active = button===e.target
        button.setAttribute('aria-pressed',active)
        if (id==='tabs') $(button.value).hidden = !active
      }
      if (id==='sizes') amount = Number(e.target.textContent.slice(1))
      if (id==='parts') portion = parseInt(e.target.textContent)
      paperPanel()
    }
  }
  $('open').onclick = place
  $('close').onclick = ()=>exit(portion,'Keluar')
  $('cancel').onclick = cancelOrder
}
