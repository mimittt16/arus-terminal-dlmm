'use strict'
let apiPause = 0
let minutes = 5
let currentPool
let bands
let chartBusy = false
let chartNext = 0
let chartErrors = 0
let drag
let customEntry = false
let scale
const series = new Map()
const snapshots = new Map()
const colors = {TP:'#50e2b6',Entry:'#8bb9ff',SL:'#ff8296'}
const priceText = n => n > 0 ? String(Number(n.toPrecision(7))) : '—'
const clock = t => new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'})

function setBands() {
  customEntry = false
  const price = currentPool?.price
  bands = price > 0 ? {Entry:price,TP:price*1.01,SL:price*.99} : null
  if (order?.id === selected) bands = {...order.levels}
}

function showChart(pool) {
  const changed = pool?.id !== currentPool?.id
  currentPool = pool
  if (changed || !bands || !pool?.price) {
    drag = null
    setBands()
    $('target').value = ''
    write('feedback','')
  }
  if (pool?.price > 0) {
    if (!customEntry && !drag && order?.id!==selected) {
      if (pool.price>=bands.TP || pool.price<=bands.SL) setBands()
      else bands.Entry = pool.price
    }
    const list = snapshots.get(selected) || []
    if (list.at(-1)?.timestamp !== updated/1000) {
      list.push({timestamp:updated/1000,close:pool.price})
      snapshots.set(selected,list.slice(-240))
    }
  }
  draw()
  loadCandles()
}

function chartKey() {
  return selected + '/' + minutes
}

async function loadCandles() {
  const key = chartKey()
  const previous = series.get(key)
  const now = Date.now()
  if (!currentPool || document.hidden || chartBusy || !isLive() ||
      now < Math.max(chartNext,apiPause) || now-(previous?.time || 0)<60000) return
  chartBusy = true
  const frame = minutes === 60 ? '1h' : minutes+'m'
  const end = Math.floor(now/1000)
  const start = end - 96*minutes*60
  const url = 'https://dlmm.datapi.meteora.ag/pools/'+selected+'/ohlcv?timeframe='+frame+'&start_time='+start+'&end_time='+end
  const controller = new AbortController()
  const timeout = setTimeout(()=>controller.abort(),12000)
  let delay = 0
  let limited = false
  try {
    const response = await fetch(url,{signal:controller.signal,credentials:'omit',cache:'no-store',redirect:'error'})
    if (!response.ok) {
      limited = response.status === 429
      const after = response.headers.get('Retry-After')
      if (after) delay = /^\d+$/.test(after) ? Number(after)*1000 : Date.parse(after)-Date.now()
      throw Error()
    }
    const {data} = await response.json()
    const candles = data.filter(c=>c && [c.open,c.close,c.high,c.low,c.timestamp].every(v=>Number.isFinite(v) && v>0)
      && c.low<=Math.min(c.open,c.close) && c.high>=Math.max(c.open,c.close) && positive(c.volume)!==null)
      .sort((a,b)=>a.timestamp-b.timestamp).slice(-96)
    if (!candles.length) throw Error()
    series.set(key,{time:Date.now(),candles})
    chartErrors = 0
    chartNext = Date.now()+1000
  } catch {
    chartErrors++
    chartNext = Date.now()+Math.max(delay || 0,Math.min(900000,60000*2**Math.min(4,chartErrors-1)))
    if (limited) apiPause = Math.max(apiPause,chartNext)
    if (previous) previous.failed = true
  } finally {
    clearTimeout(timeout)
    chartBusy = false
    draw()
  }
}

function draw() {
  const canvas = $('plot')
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  const density = Math.min(2,devicePixelRatio)
  canvas.width = width*density
  canvas.height = height*density
  const ctx = canvas.getContext('2d')
  ctx.scale(density,density)
  ctx.font = '11px monospace'
  scale = null
  if (!bands || !currentPool?.price) {
    write('levels','—')
    write('source','Harga belum tersedia')
    return
  }
  const record = series.get(chartKey())
  const local = snapshots.get(selected) || []
  const buckets = new Map(local.map(c=>[Math.floor(c.timestamp/(minutes*60)),c]))
  const data = record?.candles || [...buckets.values()]
  const stale = record && (record.failed || Date.now()-record.time>90000 ||
    Date.now()-data.at(-1).timestamp*1000 > minutes*120000)
  write('source',record ? (stale?'Basi · ':'')+'OHLCV · '+data.length+' candle · '+clock(record.time) :
    (chartErrors?'OHLCV gagal':'Memuat OHLCV')+' · '+data.length+' sampel lokal')
  write('levels',Object.keys(colors).map(k=>k+' '+priceText(bands[k])).join('  ·  '))
  const right = width-78
  const bottom = height-74
  const values = [...Object.values(bands),currentPool.price,...data.flatMap(c=>[c.low || c.close,c.high || c.close])]
  const high = Math.max(...values)
  const low = Math.min(...values)
  const padding = (high-low)*.11
  scale = drag?.scale || {top:high+padding,unit:(high-low+padding*2)/bottom}
  const y = n => (scale.top-n)/scale.unit
  function line(x1,y1,x2,y2,color) {
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.moveTo(x1,y1)
    ctx.lineTo(x2,y2)
    ctx.stroke()
  }
  ctx.fillStyle = '#91a3ba'
  for (let i=0;i<=5;i++) {
    const row = bottom*i/5
    line(0,row,right,row,'#202b39')
    ctx.fillText(priceText(scale.top-row*scale.unit),right+6,row+9)
  }
  const step = right/data.length
  const x = i => (i+.5)*step
  const volume = Math.max(1,...data.map(c=>c.volume || 0))
  data.forEach((c,i)=>{
    const cx = x(i)
    if (i%Math.ceil(data.length/(width<500?4:7))===0) {
      line(cx,0,cx,height-23,'#1d2837')
      ctx.fillStyle = '#91a3ba'
      ctx.fillText(clock(c.timestamp*1000),Math.max(0,cx-16),height-5)
    }
    if (!record) {
      if (i) line(x(i-1),y(data[i-1].close),cx,y(c.close),colors.TP)
      ctx.fillStyle = colors.TP
      ctx.fillRect(cx-2,y(c.close)-2,4,4)
      return
    }
    const color = c.close>=c.open ? colors.TP : colors.SL
    line(cx,y(c.high),cx,y(c.low),color)
    ctx.fillStyle = color
    ctx.fillRect(cx-step*.35,Math.min(y(c.open),y(c.close)),step*.7,Math.max(1,Math.abs(y(c.open)-y(c.close))))
    ctx.fillStyle = color+'77'
    ctx.fillRect(cx-step*.35,height-22,step*.7,-42*c.volume/volume)
  })
  if (record) {
    ctx.fillStyle = '#91a3ba'
    ctx.fillText('VOL',right+6,height-30)
  }
  line(0,y(currentPool.price),right,y(currentPool.price),'#ffffff66')
  Object.entries(colors).forEach(([key,color],index)=>{
    const row = y(bands[key])
    ctx.setLineDash([5,4])
    line(0,row,right,row,color)
    ctx.setLineDash([])
    const left = index*57
    ctx.fillStyle = color
    ctx.fillRect(left,row-9,52,18)
    ctx.fillStyle = '#081019'
    ctx.fillText('≡ '+key,left+3,row+4)
  })
}

function initChart() {
  const canvas = $('plot')
  new ResizeObserver(draw).observe(canvas)
  $('period').onclick = e=>{
    if (!e.target.value) return
    minutes = Number(e.target.value)
    for (const b of $('period').children) b.setAttribute('aria-pressed',b===e.target)
    draw()
    loadCandles()
  }
  $('reset').onclick = ()=>{
    setBands()
    draw()
    paperPanel()
  }
  canvas.onpointerdown = e=>{
    if (!scale || drag) return
    const distance = k=>Math.abs(e.offsetY-(scale.top-bands[k])/scale.unit)
    const keys = Object.keys(colors)
    const label = keys[Math.floor(e.offsetX/57)]
    const key = label && distance(label)<10 ? label : keys.sort((a,b)=>distance(a)-distance(b))[0]
    if (distance(key)>16 || (key==='Entry' && order?.id===selected)) return
    drag = {key,scale,before:{...bands}}
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = e=>{
    if (!drag) return
    const value = scale.top-e.offsetY*scale.unit
    const {key} = drag
    const next = {...bands,[key]:value}
    if (next.SL>0 && next.SL<next.Entry && next.Entry<next.TP && e.offsetY>=0 && e.offsetY<=canvas.clientHeight-74) {
      bands = next
      draw()
    }
  }
  canvas.onlostpointercapture = ()=>{
    if (!drag) return
    if (drag.key==='Entry') customEntry = true
    if (order?.id===selected) {
      if (currentPool.price<=bands.SL || currentPool.price>=bands.TP) bands = drag.before
      else order.levels = {...bands}
    }
    drag = null
    draw()
    paperPanel()
  }
}
