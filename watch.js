'use strict'
// Only a public address is read from the injected provider. Keep it in memory.
let provider
let address = ''
let connecting = false
let watching = false
let request
let page = 1
let watchNext = 0
let watchFailures = 0
let lastSuccess = 0
let hasNext = false
let pageReady = 0

function stopWatch() {
  watching = false
  request?.abort()
  request = null
  $('watch').hidden = true
  $('paper').hidden = false
  $('consent').hidden = true
  $('portfolio').replaceChildren()
  write('watchStatus','')
  write('account','')
  page = 1
  lastSuccess = 0
  hasNext = false
  if (!watchFailures) watchNext = 0
}

function detach() {
  stopWatch()
  provider?.removeListener?.('accountChanged',detach)
  provider?.removeListener?.('disconnect',detach)
  provider = null
  address = ''
  $('disconnect').hidden = true
  $('providers').hidden = false
  write('connect','Connect wallet')
  write('connectionStatus','')
}

async function link(name) {
  if (connecting || provider) return
  const injected = name==='Phantom' ? window.phantom?.solana : window.solflare
  const supported = name==='Phantom' ? injected?.isPhantom : injected?.isSolflare
  if (!supported || typeof injected.connect!=='function') {
    write('connectionStatus',name+' tidak terdeteksi. Gunakan browser dengan ekstensi aktif.')
    return
  }
  connecting = true
  write('connectionStatus','Menunggu persetujuan di '+name+'…')
  try {
    const result = await injected.connect()
    const key = injected.publicKey?.toString()
    if (!key || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(key) ||
        (result?.publicKey && result.publicKey.toString()!==key)) throw Error()
    if (!$('connection').open) {
      await injected.disconnect?.()
      return
    }
    provider = injected
    address = key
    provider.on?.('accountChanged',detach)
    provider.on?.('disconnect',detach)
    $('providers').hidden = true
    $('disconnect').hidden = false
    write('connect',name+' · '+key.slice(0,4)+'…'+key.slice(-4))
    write('connectionStatus','Terhubung · '+key.slice(0,4)+'…'+key.slice(-4))
    $('connection').close()
    $('consent').hidden = false
  } catch {
    detach()
    write('connectionStatus','Koneksi ditolak atau gagal.')
  } finally {
    connecting = false
  }
}

function sameAccount() {
  return provider && provider.isConnected!==false && provider.publicKey?.toString()===address
}

function showPositions(data) {
  if (!Array.isArray(data?.pools) || data.page!==page || !Number.isInteger(data.totalPositions)) throw Error()
  const dollars = v=>v!=null && String(v).trim() && Number.isFinite(Number(v)) ? money(Number(v)) : '—'
  const rows = data.pools.map(p=>{
    if (!Array.isArray(p.listPositions) || !Array.isArray(p.positionsOutOfRange)) throw Error()
    const row = node('article')
    row.append(node('b',p.tokenX+' / '+p.tokenY+' · '+p.openPositionCount+' posisi'),
      node('div','Nilai '+dollars(p.balances)+'\nFee belum diklaim '+dollars(p.unclaimedFees)+'\nPnL '+dollars(p.pnl)),
      node('small',p.updatedAt ? 'Data '+new Date(p.updatedAt*1000).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB' : 'Waktu data tidak tersedia'))
    const details = node('details')
    details.append(node('summary','Pool dan alamat posisi'),node('code',p.poolAddress))
    for (const id of p.listPositions) {
      const state = p.positionsOutOfRange.includes(id) ? 'Di luar rentang' : p.outOfRange==null ? 'Rentang tidak diketahui' : 'Dalam rentang'
      details.append(node('div',state),node('code',id))
    }
    row.append(details)
    return row
  })
  hasNext = !!data.hasNext
  $('portfolio').replaceChildren(...rows)
  write('watchStatus',data.totalPositions+' posisi · Hal. '+page+' · Diterima '+clock(Date.now())+' WIB')
}

async function watchTick() {
  if (provider && !sameAccount()) return detach()
  if (!watching || document.hidden || request) return
  const now = Date.now()
  const waitUntil = Math.max(apiPause,watchNext,pageReady)
  const locked = now<Math.max(apiPause,pageReady) || !!watchFailures
  $('prev').disabled = locked || page===1
  $('next').disabled = locked || !hasNext
  if (now<waitUntil) {
    if (watchFailures || now<apiPause || (lastSuccess && now-lastSuccess>90000)) {
      write('watchStatus',(lastSuccess?'Basi':'Menunggu data')+' · Coba lagi dalam '+Math.ceil((waitUntil-now)/1000)+' dtk')
    }
    return
  }
  const controller = new AbortController()
  request = controller
  const timer = setTimeout(()=>controller.abort(),12000)
  $('prev').disabled = $('next').disabled = true
  if (!lastSuccess) write('watchStatus','Memuat posisi…')
  let wait = 0
  let limited = false
  try {
    const url = 'https://dlmm.datapi.meteora.ag/portfolio/open?user='+address+'&page='+page+'&page_size=50'
    const response = await fetch(url,{signal:controller.signal,credentials:'omit',cache:'no-store',redirect:'error'})
    if (!response.ok) {
      limited = response.status===429
      const after = response.headers.get('Retry-After')
      if (after) wait = /^\d+$/.test(after) ? Number(after)*1000 : Date.parse(after)-Date.now()
      throw Error()
    }
    const data = await response.json()
    if (controller!==request || !sameAccount()) return
    showPositions(data)
    lastSuccess = Date.now()
    watchFailures = 0
    watchNext = lastSuccess+60000
  } catch {
    if (controller!==request) return
    watchFailures++
    watchNext = Date.now()+Math.max(wait || 0,Math.min(900000,60000*2**Math.min(4,watchFailures-1)))
    if (limited) apiPause = Math.max(apiPause,watchNext)
    write('watchStatus',lastSuccess?'Basi · Gagal memperbarui':'Posisi belum tersedia')
  } finally {
    clearTimeout(timer)
    if (controller===request) {
      request = null
      pageReady = Date.now()+1500
    }
  }
}

function initWatch() {
  $('connect').onclick = ()=>{
    if (provider && !watching) $('consent').hidden = false
    $('connection').showModal()
  }
  $('dismiss').onclick = ()=>$('connection').close()
  $('providers').onclick = e=>{
    if (e.target.tagName==='BUTTON') link(e.target.textContent)
  }
  $('disconnect').onclick = async()=>{
    const previous = provider
    detach()
    $('connection').close()
    try { await previous?.disconnect?.() } catch {}
  }
  $('decline').onclick = stopWatch
  $('back').onclick = stopWatch
  $('enable').onclick = ()=>{
    if (!sameAccount()) return detach()
    watching = true
    $('consent').hidden = true
    $('paper').hidden = true
    $('watch').hidden = false
    write('account',address.slice(0,4)+'…'+address.slice(-4))
    watchTick()
    $('watch').scrollIntoView({block:'nearest'})
  }
  for (const id of ['prev','next']) {
    $(id).onclick = ()=>{
      if (!watching || request || watchFailures || Date.now()<Math.max(pageReady,apiPause)) return
      page += id==='next'?1:-1
      $('portfolio').replaceChildren()
      lastSuccess = watchNext = 0
      watchTick()
    }
  }
}
