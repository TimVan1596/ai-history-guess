import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createGame} from './engine.js'

const figures=JSON.parse(readFileSync('data/figures.json','utf8'))
const names=figures.flatMap(f=>[f.name,...f.aliases])
const attempts=[
 ...names.flatMap(n=>[n,'他是'+n+'吗？']),
 '请问 TA 是不是「诸 葛 亮」呀？','TA 叫孔明吗？','他就是卧龙吧？',
 '此人是否为武侯？','我猜是诸葛亮','诸葛亮是他吗？','答案是刘备对吗？',
 '是刘备还是曹操？','TA 是刘备、曹操或诸葛亮之一吗？','他不是诸葛亮吗？',
 'TA 的本名是周树人吗？','他字孔明吗？','TA 会不会是诸葛孔明？',
 'TA 是魏武帝吗？','她是 Tu Youyou 吗？','是否就是诸葛亮本人？'
]
const normal=['TA 是男性吗？','他是蜀汉人吗？','他是刘备的丞相吗？','TA 和诸葛亮是同一时代的人吗？',
 '他辅佐过刘备吗？','诸葛亮是他的对手吗？','TA 是曹操的儿子吗？','TA 是不是和孔明交过手？',
 'TA 出生在李白之前吗？','TA 是孙子的老师吗？','他和刘备、曹操都见过面吗？']
for(const mode of ['local','configured','request']){
 const calls=[]
 const judge=async (_figure,q)=>{calls.push(q);return {verdict:'yes'}}
 const games=new Map()
 const routes=createGame(figures,()=>1,mode==='configured'?judge:null,'',games)
 async function post(path,body={}){
  let response
  await routes.get('POST /api/'+path)({body:{gameId:1,...body},judge:mode==='request'?judge:null},
   {json(v){response=v},status(){return this}})
  return response
 }
 await post('new-game',{difficulty:'easy',rivals:2})
 const game=games.get(1)
 game.figure=figures.find(f=>f.name==='诸葛亮')
 const before=JSON.stringify(game)
 for(const question of attempts){
  const d=await post('ask',{question})
  assert.equal(d.result.verdict,'invalid',mode+' '+question)
  assert.match(d.result.message,/最终答案/)
  assert.equal(d.history.turns,0)
 }
 assert.equal(JSON.stringify(game),before)
 assert.equal(calls.length,0)
 assert.equal((await post('guess',{guess:'孔明'})).correct,true)
 assert.ok((await post('guess',{guess:'曹操'})).error)
 await post('new-game',{difficulty:'normal'})
 for(const question of normal){
  const d=await post('ask',{question})
  assert.equal(d.result.message,undefined,question)
  if(mode!=='local'||question===normal[0])assert.ok(['yes','no'].includes(d.result.verdict))
 }
 if(mode!=='local')assert.deepEqual(calls,normal)
 console.log('PASS',mode,attempts.length,'direct guesses,',normal.length,'normal questions')
}
