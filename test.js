import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createGame} from './engine.js'
import vm from 'node:vm'
const figures=JSON.parse(readFileSync('data/figures.json'))
assert.equal(new Set(figures.map(f=>f.name)).size,99)
for(const f of figures){
 const routes=createGame(figures,()=>1)
 async function post(path,question,judge){
  let data
  await routes.get('POST /api/'+path)({body:{gameId:1,question,recent:figures.filter(x=>x!==f).map(x=>x.name),difficulty:'hard'},judge},{json(x){data=x},status(n){return this}})
  return data
 }
 await post('new-game')
 assert.equal((await post('ask','你是谁？')).result.turn,'—')
 assert.equal((await post('ask','你是女人吗')).result.verdict,f.gender==='女'?'yes':'no')
 assert.equal((await post('ask','你是秦朝以前饿的吗')).result.verdict,['春秋','战国'].includes(f.era)?'yes':'no')
 for(const q of ['TA 是文人吗？','TA 是唐朝以前的人吗？','TA 生活在宋朝以前吗？','TA 是武将吗？','TA 是皇帝吗？','TA 是男性吗？'])
  assert.notEqual((await post('ask',q)).result.verdict,'invalid',q)
 assert.equal((await post('ask','TA 是男性吗',async()=>({verdict:'partial',explanation:'测试'}))).result.verdict,'invalid')
 assert.equal((await post('ask','TA 是女性吗',async()=>{throw Error()})).result.verdict,f.gender==='女'?'yes':'no')
 assert.equal((await post('hint')).hintsUsed,1)
 assert.ok((await post('hint')).error)
 assert.equal((await post('resume')).turns,9)
}
const html=readFileSync('猜历史人物.html','utf8')
const storage=new Map()
function load(source=html,window={}){
 const nodes={}
 function element(){return {style:{},children:[],classList:{add(){},remove(){}},addEventListener(k,f){this[k]=f},append(){},querySelector:element,focus(){},close(){},showModal(){},getContext:()=>new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(t,k)=>t[k]||(()=>{})})}}
 vm.runInNewContext(source.split('<script>')[1].split('</script>')[0],{window,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},document:{getElementById:k=>nodes[k]??=element(),createElement:element,querySelector:element},matchMedia:()=>({matches:false}),innerWidth:1280,innerHeight:800,addEventListener(){},setTimeout(){},clearTimeout(){},Math:Object.assign(Object.create(Math),{random:()=>0})})
 return nodes
}
let nodes=load()
await new Promise(setImmediate)
await nodes['start-btn'].click()
nodes.question.value='TA 是男人吗'
await nodes['ask-form'].submit({preventDefault(){}})
nodes=load()
await new Promise(setImmediate)
assert.equal(nodes.remaining.textContent,'19 / 20')
await nodes['hint-btn'].click()
nodes.guess.value='嬴政'
await nodes['guess-form'].submit({preventDefault(){}})
nodes.stats.onclick()
assert.match(nodes.records.innerHTML,/1330 分/)
await nodes['again-btn'].click()
assert.equal(nodes.remaining.textContent,'20 / 20')
console.log('PASS 99 figures, AI mock/fallback, offline resume, score, replay')
// Exercise the real HTTP handler in-process without opening a port.
import {createGame as gameFactory} from './engine.js'
const source=readFileSync('server.js','utf8')
let handler,called=false
vm.runInNewContext(source.slice(source.indexOf('const deep=')),{
 figures,randomUUID:()=>1,createGame:gameFactory,PORT:3000,process:{env:{}},AbortSignal,
 createServer:fn=>{handler=fn;return {listen(){}}},
 fetch:async(url,opts)=>{
  assert.equal(url,'https://api.deepseek.com/chat/completions')
  assert.equal(opts.headers.Authorization,'Bearer sk-mock')
  assert.equal(JSON.parse(opts.body).model,'deepseek-flash')
  called=true
  return {ok:true,json:async()=>({choices:[{message:{content:'{"verdict":"yes","explanation":"TA 是中华民国临时大总统"}'}}]})}
 }
})
async function request(url,body){
 let response
 await handler({method:'POST',url,headers:{host:'localhost:3000',origin:'http://localhost:3000','content-type':'application/json','x-deepseek-key':'sk-mock'},setEncoding(){},async *[Symbol.asyncIterator](){yield JSON.stringify(body)}},{setHeader(){},end(v){response=v}})
 assert(!response.includes('sk-mock'))
 return JSON.parse(response)
}
await request('/api/new-game',{})
const response=await request('/api/ask',{gameId:1,question:'是民国的吗'})
assert.equal(response.result.verdict,'yes')
assert.doesNotMatch(JSON.stringify(response),/临时大总统|explanation/)
assert(called)
console.log('PASS HTTP judge discards extra fields')
for(const count of [1,2]){
 const games=new Map()
 const routes=createGame(figures,()=>1,null,'',games)
 async function post(path,body={}){
  let data
  await routes.get('POST /api/'+path)({body:{gameId:1,...body}},{json(x){data=x},status(){return this}})
  return data
 }
 for(const f of figures){
  await post('new-game',{rivals:count})
  games.get(1).figure=f
  assert.ok((await post('hint')).error)
  let h=(await post('ask',{question:'TA 是谁？'})).history
  assert.equal(h.rivals[0].left,99)
  while(!h.locked&&h.turns<20){
   h=(await post('ask',{question:'TA 是男性吗'})).history
   assert(!h.rivals.some(r=>r.trace||r.pool))
  }
  assert(h.locked,f.name)
  assert((await post('ask',{question:'TA 是男性吗'})).error)
  const d=await post('guess',{guess:f.name})
  assert(d.correct&&d.history.rivals.some(b=>b.left===1&&b.trace.length))
 }
}
console.log('PASS 198 bot races')
const manifest=JSON.parse(readFileSync('utools/plugin.json'))
for(const k of ['logo','preload','main'])assert(readFileSync('utools/'+manifest[k]).length)
const plugin=readFileSync('utools/index.html','utf8')
for(const script of plugin.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(script[1])
assert(plugin.includes('window.historyJudge.bind'))
assert(!plugin.includes('localhost:3000'))
console.log('PASS uTools manifest and script checks')
const virtualFiles=new Map()
const runtime={utools:{getPluginLocalDataPath:()=>'/test'}}
let sent=false
const https={
 request(url,opts,callback){
  assert.equal(url,'https://api.deepseek.com/chat/completions')
  assert.equal(opts.headers.Authorization,'Bearer sk-fake')
  sent=true
  return {on(){},end(){
   const listeners={}
   callback({setEncoding(){},on(k,fn){listeners[k]=fn}})
   listeners.data(JSON.stringify({choices:[{message:{content:JSON.stringify({verdict:'yes',explanation:'临时大总统'})}}]}))
   listeners.end()
  }}
 }
}
const fs={existsSync:p=>virtualFiles.has(p),readFileSync:p=>virtualFiles.get(p),writeFileSync:(p,v)=>virtualFiles.set(p,v),renameSync:(a,b)=>{virtualFiles.set(b,virtualFiles.get(a));virtualFiles.delete(a)}}
vm.runInNewContext(readFileSync('utools/preload/services.js','utf8'),{window:runtime,AbortSignal,require:n=>({'node:fs':fs,'node:https':https,'node:path':{join:(...x)=>x.join('/')}})[n]})
const plug=load(plugin,runtime)
await new Promise(setImmediate)
plug.key={value:"sk-fake"}
plug.connect.onsubmit({preventDefault(){}})
await plug['start-btn'].click()
plug.question.value='是民国的吗'
await plug['ask-form'].submit({preventDefault(){}})
assert(sent)
assert.doesNotMatch([...virtualFiles.values()].join(''),/sk-fake|临时大总统.*解释|explanation/)
const reloaded=load(plugin,runtime)
await new Promise(setImmediate)
assert.equal(reloaded.remaining.textContent,'19 / 20')
console.log('PASS simulated uTools bridge, key isolation and saved game')
