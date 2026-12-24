const $ = (id) => document.getElementById(id);
let rivals=0,locked=false;
let gameId = null, maxTurns = 20, turns = 0, hintsUsed = 0, busy = false;
const labels = { yes: '是', no: '不是', partial: '部分正确', uncertain: '存在争议', unknown: '资料不足', invalid: '换个问法' };
const el = {
  status: $('ai-status'), difficulty: $('difficulty'), start: $('start-btn'), remaining: $('remaining'), progress: $('progress'), hintCount: $('hint-count'), hint: $('hint-btn'), giveup: $('giveup-btn'), state: $('game-state'), welcome: $('welcome'), history: $('history'), askForm: $('ask-form'), question: $('question'), turnLabel: $('turn-label'), guessArea: $('guess-area'), guessForm: $('guess-form'), guess: $('guess'), result: $('result-panel'), toast: $('toast')
};
async function api(url, body={}) { const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...(key&&url==='/api/ask'?{'X-DeepSeek-Key':key}:{})},body:JSON.stringify(body)}); const d=await r.json(); if(!r.ok) throw new Error(d.error||'请求失败'); return d; }
function toast(message){el.toast.textContent=message;el.toast.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.toast.classList.remove('show'),3200)}
function setBusy(value){busy=value;el.start.disabled=value;el.hint.disabled=value||!gameId||hintsUsed>=limit;el.giveup.disabled=value||!gameId;el.question.disabled=value||locked||turns>=maxTurns;el.turnLabel.disabled=el.question.disabled;el.guessForm.querySelector("button").disabled=value}
function updateStats(){el.remaining.textContent=`${Math.max(0,maxTurns-turns)} / ${maxTurns}`;el.progress.style.width=`${100-turns/maxTurns*100}%`;el.hintCount.textContent=`${limit-hintsUsed} / ${limit}`;el.turnLabel.textContent=`${locked?'已封盘':turns>=maxTurns?"已用完":"第 "+(turns+1)+" 问"}`;el.hint.disabled=busy||!gameId||hintsUsed>=limit;el.giveup.disabled=busy||!gameId;}
function showGame(){$("play").hidden=false;el.welcome.classList.add('hidden');el.result.classList.add('hidden');el.history.classList.remove('hidden');el.askForm.classList.remove('hidden');el.guessArea.classList.remove('hidden');el.state.textContent='推理进行中';el.question.focus()}
const sources=new Map([
 ['local','本地题库'],['deepseek','DeepSeek'],['fallback','AI 异常，已回退本地'],
 ['remote','其他远程模型'],['unknown','来源未知']
])
function sourceBadge(entry){
 const code=sources.has(entry.source)?entry.source:'unknown'
 const badge=document.createElement('span')
 badge.className='source source-'+code
 badge.textContent=sources.get(code)
 return badge
}
function addTurn(entry){const node=document.createElement('div');node.className='turn';const number=document.createElement('div');number.className='turn-number';number.textContent=entry.turn;const content=document.createElement('div');content.className='turn-content';const q=document.createElement('div');q.className='question-text';q.textContent=entry.question;const line=document.createElement('div');line.className='answer-line';const verdict=document.createElement('span');verdict.className=`verdict ${entry.verdict}`;verdict.textContent=labels[entry.verdict]||entry.verdict;line.append(verdict,sourceBadge(entry));content.append(q,line);node.append(number,content);el.history.append(node);el.history.scrollTop=el.history.scrollHeight;}
function endGame(data, won){
 const draw=won&&data.history.locked
 const rank=rivals?(draw?'平局':won?'抢先猜中':'挑战失败'):''
 won=won&&!draw
 const score=won?modes[level].points-turns*20-hintsUsed*150:0
 records.unshift({date:new Date().toLocaleString(),name:data.answer,won,draw,rank,bots:data.history.rivals,score,turns,hintsUsed,level,log:data.history.log,guess:data.correct===undefined?'放弃':el.guess.value.trim()})
 save('matches',records)
 save('current',null)
 gameId=null;$("play").hidden=true;el.askForm.classList.add('hidden');el.guessArea.classList.add('hidden');el.result.classList.remove('hidden');el.history.classList.add('hidden');el.state.textContent='本局已结束';el.hint.disabled=true;el.giveup.disabled=true;const facts=(data.reveal?.facts||[]).slice(0,4).map(x=>`<div>· ${escapeHtml(x)}</div>`).join('');el.result.innerHTML=`<div class="result-symbol">${draw?'和':won?'胜':'史'}</div><h3>${rank||(won?'猜中了！':'谜底揭晓')}</h3><p>${score} 分 · ${turns} 问 · ${hintsUsed} 提示 · ${streak()} 连胜</p><h3 style="color:var(--gold);margin-top:4px">${escapeHtml(data.answer)}</h3><div class="reveal-facts"><div>所处时代：${escapeHtml(data.reveal?.era||'—')}</div><div>主要身份：${escapeHtml((data.reveal?.roles||[]).join('、'))}</div>${facts}</div>${review(data.history.rivals)}<button id="again-btn" class="btn btn-primary">再玩一局</button>`;$('again-btn').addEventListener('click',startGame);el.result.append(home);}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function startGame(){if(busy)return;setBusy(true);try{const d=await api('/api/new-game',{difficulty:level,rivals,recent:records.slice(0,10).map(r=>r.name)});gameId=d.gameId;maxTurns=d.maxTurns;turns=0;hintsUsed=0;el.history.innerHTML='';el.question.value='';el.guess.value='';el.result.classList.add('hidden');el.history.classList.remove('hidden');race(d.history);showGame();updateStats();save('current',gameId);intro([]);}catch(e){toast(e.message)}finally{setBusy(false);updateStats()}}
el.start.addEventListener('click',startGame);
el.askForm.addEventListener('submit',async e=>{e.preventDefault();if(busy||!gameId)return;const question=el.question.value.trim();if(!question)return;setBusy(true);el.state.textContent='正在判定…';try{const d=await api('/api/ask',{gameId,question});if(d.result.message){clue(d.result.message,d.result);return}race(d.history);addTurn(d.result);picks(d.history.log);turns=d.history.turns;el.question.value='';updateStats();if(turns>=maxTurns){el.question.disabled=true;toast('提问次数已用完，请提交最终猜测或揭晓答案。')}}catch{toast('提问未完成，请稍后重试。')}finally{setBusy(false);updateStats();el.state.textContent=modes[level].name+" · 推理中";el.question.focus()}});
el.guessForm.addEventListener('submit',async e=>{e.preventDefault();if(busy||!gameId)return;const guess=el.guess.value.trim();if(!guess){toast('先输入一个人物姓名。');return}setBusy(true);try{const d=await api('/api/guess',{gameId,guess});endGame(d,d.correct)}catch(e){toast(e.message)}finally{setBusy(false)}});
el.hint.addEventListener('click',async()=>{if(busy||!gameId)return;setBusy(true);try{const d=await api('/api/hint',{gameId});hintsUsed=d.hintsUsed;clue(`提示 ${hintsUsed}/${limit}：${d.hint}`)}catch(e){toast(e.message)}finally{setBusy(false);updateStats();el.state.textContent=modes[level].name+" · 推理中";el.question.focus()}});
el.giveup.addEventListener('click',async()=>{if(busy||!gameId)return;if(!confirm('确定要揭晓答案并结束本局吗？'))return;setBusy(true);try{const d=await api('/api/give-up',{gameId});endGame(d,false)}catch(e){toast(e.message)}finally{setBusy(false)}});

const home=document.createElement('button')
home.textContent='更换难度'
home.onclick=()=>{el.result.classList.add('hidden');el.welcome.classList.remove('hidden')}
function clue(message,entry){
  const p=document.createElement('p')
  p.className='clue'
  p.textContent=message
  if(entry)p.append(sourceBadge(entry))
  el.history.append(p)
  el.history.scrollTop=el.history.scrollHeight
}
const modes={
 easy:{name:'入门',points:1000,hints:3,buttons:['TA 是男性吗？','TA 是皇帝吗？','TA 是唐朝以前的人吗？','TA 是文人吗？']},
 normal:{name:'标准',points:1500,hints:2,buttons:['TA 生活在宋朝以前吗？','TA 是武将吗？']},
 hard:{name:'进阶',points:2000,hints:1,buttons:[]}
}
let level='normal',limit=2,key='',configured=false
function read(k){try{return JSON.parse(localStorage.getItem('shimi:'+k))}catch{return null}}
function save(k,v){try{localStorage.setItem('shimi:'+k,JSON.stringify(v))}catch{toast('浏览器存储不可用，无法保存新记录')}}
const records=read('matches')||[]
function streak(){
 const stop=records.findIndex(r=>!r.won)
 return stop<0?records.length:stop
}
function select(d){
 level=d
 const m=modes[d]
 limit=m.hints
 $('mode').textContent='99 人图鉴 · '+m.buttons.length+' 个快捷问题 · '+(rivals?'同题竞速，无提示':limit+' 次提示')
 for(const b of el.difficulty.children)b.setAttribute('aria-pressed',String(b.value===d))
}
for(const b of el.difficulty.children)b.onclick=()=>select(b.value)
function arena(count){
 rivals=count
 for(const b of $('arena').children)b.setAttribute('aria-pressed',String(Number(b.value)===count))
 select(level)
}
for(const b of $('arena').children)b.onclick=()=>arena(Number(b.value))
function review(bots){
 return (bots||[]).map(b=>`<details><summary>${escapeHtml(b.name)} · 剩 ${Number(b.left)} 人</summary>${(b.trace||[]).map(t=>'<p>'+escapeHtml(t)+'</p>').join('')}</details>`).join('')
}
function race(g){
 const bots=g.rivals||[]
 arena(bots.length)
 locked=!!g.locked
 el.hint.hidden=!!rivals
 $('race').hidden=!rivals
 $('race').innerHTML=bots.map(b=>`<span>◆ ${escapeHtml(b.name)}　${b.left===1?'已锁定':'剩 '+Number(b.left)+' 人'}</span>`).join('')+(locked?'<strong>最后抢答！猜中可打平</strong>':'')
 if(locked)el.guess.focus()
}
select(level)
function picks(log){
 $('picks').innerHTML='';if(locked)return
 for(const text of modes[level].buttons){
  if(log.some(x=>x.question===text))continue
  const b=document.createElement('button')
  b.type='button';b.textContent=text
  b.onclick=()=>{if(!el.question.disabled){el.question.value=text;el.askForm.requestSubmit()}}
  $('picks').append(b)
 }
}
function intro(log){
 el.state.textContent=modes[level].name+' · 推理中'
 clue(rivals?'每问一步，AI 同步排除。抢在对手锁定前猜中！':'神秘人已现身。请用是非题推断 TA 的身份。')
 for(const x of log)x.hint?clue('✦ '+x.hint):addTurn(x)
 picks(log)
}
$('stats').onclick=()=>{
 const wins=records.filter(r=>r.won)
 const top=[...wins].sort((a,b)=>b.score-a.score).slice(0,5)
 const badges=[['初露锋芒',wins.length],['五问破局',wins.some(r=>r.turns<=5)],['独立推理',wins.some(r=>!r.hintsUsed)],['进阶通关',wins.some(r=>r.level==='hard')]]
 $('records').innerHTML=`<p>${wins.length} 胜 / ${records.length} 局　${streak()} 连胜　收集 ${new Set(wins.map(r=>r.name)).size}/99</p>
 ${badges.map(([name,on])=>`<span class="${on?'earned':'locked'}">${on?'◆':'◇'} ${name}</span>`).join('')}
 <h3>个人最高分 · TOP 5</h3>
 ${top.map((r,i)=>`<div class="row"><b>${i+1}　${escapeHtml(r.name)}</b>${modes[r.level].name} · ${r.turns} 问 <strong>${r.score} 分</strong></div>`).join('')||'赢下一局，即可上榜。'}
 <h3>逐局复盘</h3>${records.map(r=>`<details><summary>${r.rank||(r.won?'胜':'负')} · ${escapeHtml(r.name)} · ${modes[r.level].name} · ${r.score} 分 <small>${escapeHtml(r.date)}</small></summary>
 ${r.log.map(x=>x.hint?'<p>✦ '+escapeHtml(x.hint)+'</p>':`<p>${escapeHtml(x.question)}　<b>${labels[x.verdict]}</b> <span class="source ${x.source==='fallback'?'source-fallback':''}">${sources.get(x.source)||sources.get('unknown')}</span></p>`).join('')}
 最终作答　${escapeHtml(r.guess)}${review(r.bots)}</details>`).join('')||'暂无记录'}`
 $('board').showModal()
}
el.status.onclick=()=>{
 const offline=location.protocol==='file:'&&!globalThis.historyJudge
 $('info').textContent=offline?'离线版只使用题库。请双击「启动游戏.command」，在打开的网页中接入 DeepSeek。':configured?'已使用服务器配置的模型。': '密钥仅在本页使用，刷新即清除。问题和目标档案将发送至 DeepSeek，可能产生费用。留空提交可切回题库。'
 $('connect').hidden=offline||configured
 $('settings').showModal()
}
$('connect').onsubmit=e=>{
 e.preventDefault()
 const value=$('key').value.trim()
 if(value&&!/^sk-[\w-]+$/.test(value)){ $('info').textContent='请检查密钥格式，应以 sk- 开头。';return }
 key=value
 $('key').value=''
 el.status.textContent=key?'DeepSeek · 优先':'接入 DeepSeek'
 $('settings').close()
}
async function init(){
 setBusy(true)
 try{
  const c=await (await fetch('/api/config')).json()
  configured=c.aiConfigured
  el.status.textContent=configured?c.model:'接入 DeepSeek'
  const id=read('current')
  if(id){
   const g=await api('/api/resume',{gameId:id})
   if(g.status==='playing'){
    gameId=id;turns=g.turns;maxTurns=g.maxTurns;hintsUsed=g.hintsUsed
    race(g);select(g.difficulty);showGame();intro(g.log);updateStats()
   }
  }
 }catch(e){toast(e.message)}
 finally{setBusy(false)}
}
init()
