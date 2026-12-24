import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import vm from 'node:vm'
import {createGame} from './engine.js'

const read=p=>readFileSync(p,'utf8')
const manifest=JSON.parse(read('utools/plugin.json'))
for(const field of ['main','preload','logo']) assert(existsSync(join('utools',manifest[field])))
assert.deepEqual(manifest.features.map(({code,cmds})=>[code,cmds]),
  [['history-guess',['猜历史人物','史谜','历史人物猜谜']]])
const page=read(join('utools',manifest.main))
const script=new vm.Script(page.split('<script>')[1].split('</script>')[0])
const preload=read(join('utools',manifest.preload)).split('window.historyJudge=')[0]
const figures=JSON.parse(read('data/figures.json'))
const cases=[
 ['司马懿','曹魏','政治家、军事家、权臣'],
 ['李鸿章','清朝','官员、外交家、洋务运动代表人物'],
 ['蔡元培','近代中国','教育家、思想家、革命家']
]

// Exercise the plugin's storage bridge against memory only.
function store(files){
 const fs={
   existsSync:p=>files.has(p),readFileSync:p=>files.get(p),
   writeFileSync:(p,v)=>files.set(p,v),
   renameSync:(a,b)=>{files.set(b,files.get(a));files.delete(a)}
 }
 const window={utools:{getPluginLocalDataPath:()=>'/virtual'}}
 vm.runInNewContext(preload,{window,require:n=>({'node:fs':fs,'node:path':{join}})[n]})
 return window
}
async function load(files,index,poolSize=figures.length,judge=null){
 const nodes={}
 function element(){
  return {children:[],style:{},classList:{add(){},remove(){}},append(...items){this.children.push(...items)},
   focus(){},showModal(){},addEventListener(type,fn){this[type]=fn},
   querySelector:element,getContext:()=>new Proxy({createLinearGradient:()=>({addColorStop(){}})},
     {get:(o,k)=>o[k]||(()=>{})}),setAttribute(k,v){this[k]=v}}
 }
 const getElementById=id=>nodes[id]??=element()
 for(const id of ['arena','difficulty']){
  const buttons=page.split('id="'+id+'">')[1].split('</div>')[0]
  getElementById(id).children=Array.from(buttons.matchAll(/button value="([^"]+)"/g),m=>({...element(),value:m[1]}))
 }
 // Inject only in the isolated test VM, without invoking the network bridge.
 const runtime=judge?new vm.Script(page.split('<script>')[1].split('</script>')[0]
   .replace(",null,'',savedGames)",",mockJudge,'',savedGames)")):script
 runtime.runInNewContext({mockJudge:judge,window:store(files),document:{getElementById,createElement:element,querySelector:element},
  Math:Object.assign(Object.create(Math),{random:()=>(index+.5)/poolSize}),
  innerWidth:800,innerHeight:544,matchMedia:()=>({matches:false}),addEventListener(){},
  confirm:()=>true,setTimeout(){},clearTimeout(){}})
 await new Promise(setImmediate)
 return nodes
}

for(const rivals of [0,1,2]){
 for(const outcome of ['win','loss','reveal']){
  const [name,era,roles]=cases[rivals]
  const index=figures.findIndex(f=>f.name===name)
  const files=new Map()
  const saved=n=>JSON.parse(files.get('/virtual/history-'+n+'.json'))
  let ui=await load(files,index)
  ui.arena.children[rivals].onclick()
  await ui['start-btn'].click()
  assert.equal(saved(0).figure.name,name)
  assert.equal(saved(0).id,saved(1))
  if(!rivals){
   await ui['hint-btn'].click()
   await ui['hint-btn'].click()
   assert.match(saved(0).log[0].hint,/曹魏/)
   assert.match(saved(0).log[1].hint,/政治家、军事家/)
  }
  ui.question.value='TA 是男性吗？'
  await ui['ask-form'].submit({preventDefault(){}})
  ui=await load(files,index)
  assert.equal(ui.remaining.textContent,'19 / 20')
  assert.equal(ui.arena.children[rivals]['aria-pressed'],'true')
  if(outcome==='reveal')await ui['giveup-btn'].click()
  else{
   ui.guess.value=outcome==='win'?name:'秦始皇'
   await ui['guess-form'].submit({preventDefault(){}})
  }
  const result=ui['result-panel'].innerHTML
  for(const expected of [name,'所处时代：'+era,'主要身份：'+roles,...figures[index].facts.slice(0,4)])
   assert(result.includes(expected),rivals+' AI / '+outcome+' / 缺少 '+expected)
  assert.equal(saved(0),null)
  assert.equal(saved(1),null)
  const [record]=saved(2)
  assert.equal(saved(2).length,1)
  assert.equal(record.name,name)
  assert.equal(record.won,outcome==='win')
  assert.equal(record.guess,outcome==='reveal'?'放弃':outcome==='win'?name:'秦始皇')
  assert.equal(record.bots.length,rivals)
  assert.equal(record.level,'normal')
  assert.equal(record.turns,1)
  assert.equal(record.score,outcome==='win'?(rivals?1480:1180):0)
  const reopened=await load(files,index)
  reopened.stats.onclick()
  assert(reopened.records.innerHTML.includes(name))
  console.log('PASS',rivals,'AI',outcome,name)
 }
}
for(const f of figures){
 const routes=createGame([f],()=>1)
 const post=async(path,guess)=>{
  let data
  await routes.get('POST /api/'+path)({body:{gameId:1,guess}},{json:value=>{data=value}})
  return JSON.parse(JSON.stringify(data))
 }
 for(const guess of [f.name,'错误答案',null]){
  const start=await post('new-game')
  assert(!('reveal' in start))
  const result=await post(guess?'guess':'give-up',guess)
  assert.deepEqual(result.reveal,{name:f.name,era:f.era,roles:f.roles,facts:f.facts})
 }
}
console.log('PASS',figures.length*3,'engine results, local storage and commands')


// Reproduce the original easy-mode case in the generated plugin.
{
 const files=new Map()
 const ui=await load(files,4,13)
 ui.difficulty.children[0].onclick()
 await ui['start-btn'].click()
 const active=()=>JSON.parse(files.get('/virtual/history-0.json'))
 assert.equal(active().figure.name,'诸葛亮')
 for(const question of ['他是诸葛亮吗？','TA 是孔明吗？','刘备吗？']){
  ui.question.value=question
  await ui['ask-form'].submit({preventDefault(){}})
  assert.match(ui.history.children.at(-1).textContent,/最终答案/)
  assert.equal(ui.remaining.textContent,'25 / 25')
  assert.equal(active().questions.length,0)
  assert.equal(active().log.length,0)
 }
 ui.question.value='TA 是男性吗？'
 await ui['ask-form'].submit({preventDefault(){}})
 assert.equal(ui.remaining.textContent,'24 / 25')
 ui.guess.value='孔明'
 await ui['guess-form'].submit({preventDefault(){}})
 assert.match(ui['result-panel'].innerHTML,/猜中了/)
 assert.equal(active(),null)
 console.log('PASS uTools easy mode: blocked names, normal question and final alias')
}

// Check the actual generated entry point, including dataset and relative assets.
assert(page.includes(read('engine.js').replace('export ','')))
assert(page.includes(read('public/app.js').replaceAll('localStorage.', 'window.historyStore.')))
assert(page.includes(read('public/scene.js')))
assert(page.includes(read('utools/layout.css')))
assert(page.includes('const routes=createGame('+read('data/figures.json')))
assert.doesNotMatch(page,/<(?:script|img)[^>]*\bsrc=|<link\b|url\(|localhost:3000/i)
assert.equal(JSON.parse(read('utools/preload/package.json')).type,'commonjs')
for(const [,dep] of read(join('utools',manifest.preload)).matchAll(/require\(['"]([^'"]+)['"]\)/g)){
 assert(['node:fs','node:path','node:https'].includes(dep))
}
console.log('PASS plugin runtime assets, engine, dataset and built-in dependencies')

for(const rivals of [0,1,2]){
 const files=new Map()
 const saved=n=>JSON.parse(files.get('/virtual/history-'+n+'.json'))
 const write=(n,g)=>files.set('/virtual/history-'+n+'.json',JSON.stringify(g))
 const ask=async (ui,q)=>{
  ui.question.value=q
  await ui['ask-form'].submit({preventDefault(){}})
 }
 function badges(ui){
  return ui.history.children.filter(c=>c.className==='turn')
    .map(c=>c.children[1].children[1].children[1].textContent)
 }
 let ui=await load(files,0)
 ui.arena.children[rivals].onclick()
 await ui['start-btn'].click()
 await ask(ui,'TA 是谁？')
 assert.deepEqual(badges(ui),['本地题库'])
 await ask(ui,'TA 是男性吗？')
 assert.equal(saved(0).turns,1)
 assert.equal(saved(0).log.at(-1).source,'local')
 // Simulate a save that predates source metadata on both arrays.
 const old=saved(0)
 delete old.log[0].source
 delete old.questions[0].source
 write(0,old)
 let calls=0
 ui=await load(files,0,figures.length,async()=>{
  calls++
  if(calls===1)return {verdict:'invalid',source:'local',explanation:'PRIVATE_DETAIL'}
  if(calls===2)return {verdict:'no',source:'fallback',explanation:'PRIVATE_DETAIL'}
  throw Error('PRIVATE_DETAIL')
 })
 const expected=['来源未知','本地题库']
 assert.deepEqual(badges(ui),expected)
 const before=saved(0).bots
 await ask(ui,'他是刘备的丞相吗？')
 expected.push('DeepSeek')
 assert.deepEqual(badges(ui),expected)
 assert.equal(saved(0).log.at(-1).verdict,'invalid')
 assert.equal(saved(0).turns,1)
 assert.deepEqual(saved(0).bots,before)
 await ask(ui,'TA 是女性吗？')
 expected.push('DeepSeek')
 assert.equal(saved(0).log.at(-1).verdict,'no')
 assert.equal(saved(0).turns,2)
 await ask(ui,'TA 是皇帝吗？')
 expected.push('AI 异常，已回退本地')
 assert.equal(saved(0).log.at(-1).verdict,'yes')
 assert.equal(saved(0).turns,3)
 await ask(ui,'他是刘备的丞相吗？')
 expected.push('AI 异常，已回退本地')
 assert.equal(saved(0).log.at(-1).verdict,'invalid')
 assert.equal(saved(0).turns,3)
 assert.equal(calls,4)
 assert.deepEqual(badges(ui),expected)
 assert.equal(ui.remaining.textContent,'17 / 20')
 for(const b of saved(0).bots)assert.equal(b.trace.length,3)
 assert(!JSON.stringify([...files.values()]).includes('PRIVATE_DETAIL'))
 ui=await load(files,0)
 assert.deepEqual(badges(ui),expected)
 await ui['giveup-btn'].click()
 const records=saved(2)
 assert.deepEqual(records[0].log.map(x=>x.source),['unknown','local','deepseek','deepseek','fallback','fallback'])
 // Older completed games lack source fields too.
 records[0].log.forEach(x=>delete x.source)
 const past=saved(2)
 write(2,[...past,...records])
 ui=await load(files,0)
 ui.stats.onclick()
 for(const label of new Set(expected))assert(ui.records.innerHTML.includes(label))
 assert.equal(ui.records.innerHTML.split('来源未知').length-1,7)
 assert.doesNotMatch(ui.records.innerHTML,/PRIVATE_DETAIL/)
 console.log('PASS sources, counts, legacy saves and replay:',rivals,'AI')
}
