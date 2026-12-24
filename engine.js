export function createGame(figures,randomUUID,judge,model,games=new Map()){
const routes=new Map();

const answerLabels = {
  yes: '是', no: '不是', partial: '部分正确', uncertain: '存在争议', unknown: '资料不足', invalid: '问题不成立'
};

function publicFigure(f) {
  return { name: f.name, era: f.era, roles: f.roles, facts: f.facts };
}
function normalize(s) { return String(s || '').toLowerCase().replace(/[\s··\-—_，。！？、,.!?：:；;“”"'（）()【】\[\]]/g, ''); }
// Use the full roster, never the secret figure or the difficulty pool.
function compact(text){
  return text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}\p{Cf}]/gu,'')
}
const identities=new Set(['诸葛孔明','诸葛武侯','曹孟德','刘玄德','孙仲谋','司马仲达'])
for(const f of figures){
  for(const name of [f.name,...(f.aliases||[])]){
    identities.add(compact(name))
    identities.add(compact(name.replace(/（(?:追尊|称誉)）$/,'')))
  }
}
identities.delete('')
const identityPattern=new RegExp([...identities].sort((a,b)=>b.length-a.length).join('|'),'gu')
const identityIntro=new RegExp('^(?:'+[
  '请问|我想问一下|我想问|我猜想|我猜|我认为|我觉得|难道|莫非|会不会|有没有可能|是否|是不是|不就是|不是|就是|可能|应该|到底|真的是|真的|其实|正是',
  '名叫|叫做|又叫|叫作|本名|原名|别名|真名|姓名|名字|名讳|字号|别号|绰号|谥号|庙号|外号|别称|人称|号称|被称为|名为|又名|叫|名|字|号',
  '正确答案|最终答案|答案|谜底|目标人物|历史人物|神秘人物|神秘人|这个人|那个人|这位人物|此人|这位|那位|这个|那个|人物|身份|ta|他|她|你|您|的|是|为|就|会|不|对|猜'
].join('|')+')+','u')
function isDirectGuess(question){
  // Only match complete identity questions. Leave predicates such as
  // “刘备的丞相” and “和曹操交过手” intact for the normal judge.
  const text=compact(question).replace(identityPattern,'#')
  if(!text.includes('#'))return false
  const rest=text.replace(identityIntro,'')
  return /^#(?:(?:还是|或者|或是|和|与|或|及|以及|就是|是)?#)*(?:之一|本人|中的一个|其中一位)?(?:就是|是不是|是)?(?:ta|他|她|你|此人|答案|谜底)?(?:对不对|对|没错|正确|是不是|是吗|不是吗)?[吗嘛么呢吧啊呀了]*$/u.test(rest)
}

// Only the referee evaluates the chosen predicate on the secret figure.
function chooseMove(bot){
  const pool=bot.pool
  const tests=[]
  function test(text,check){
    const n=pool.filter(check).length
    if(n&&n<pool.length)tests.push({text,check,balance:Math.min(n,pool.length-n)})
  }
  for(const era of timeline.slice(1)){
    const i=timeline.indexOf(era)
    test('早于'+era.split(' ')[0]+'？',f=>timeline.findIndex(a=>a.split(' ').includes(f.era))<i)
  }
  for(const r of new Set(pool.flatMap(x=>x.roles)))test('身份包含'+r+'？',f=>f.roles.includes(r))
  test('是女性？',f=>f.gender==='女')
  for(const n of new Set(pool.map(f=>f.name[0])))test('首字是'+n+'？',f=>f.name[0]===n)
  tests.sort((a,b)=>b.balance-a.balance)
  const pick=bot.style===0?tests.filter(t=>t.balance>=tests[0].balance*0.62).at(-1):tests[0]
  return pick||{text:'是'+pool[0].name+'？',check:f=>f.name===pool[0].name}
}
function advance(g){
  for(const bot of g.bots||[]){
    if(bot.pool.length===1)continue
    const move=chooseMove(bot)
    const answer=move.check(g.figure)
    bot.pool=bot.pool.filter(f=>move.check(f)===answer)
    bot.trace.push(move.text+(answer?'是':'不是')+' · 剩 '+bot.pool.length+' 人')
    if(bot.pool.length===1)g.locked=true
  }
}
function safeHistory(g) {
  const clean=({question,turn,verdict,hint,source})=>hint?{hint}:{
    question,turn,verdict,source:['deepseek','local','fallback','remote'].includes(source)?source:'unknown'
  }
  const rivals=(g.bots||[]).map(b=>({name:b.name,left:b.pool.length,...(g.status==='finished'?{trace:b.trace}:{})}))
  return { rivals,locked:!!g.locked,difficulty:g.difficulty, log:g.log.map(clean), questions:g.questions.map(clean), turns: g.turns, maxTurns: g.maxTurns, hintsUsed: g.hintsUsed, status: g.status };
}
function getGame(req, res) {
  const g = games.get(req.body.gameId || req.params.id);
  if (!g) { res.status(404).json({ error: '游戏不存在或已过期，请重新开始。' }); return null; }
  if(g.pending){res.status(409).json({error:'上一问仍在判定'});return null}
  return g;
}

routes.set('GET ' + '/api/config', (_req, res) => res.json({ aiConfigured: Boolean(judge), model: model, figureCount: figures.length }));

routes.set('POST ' + '/api/new-game', (req, res) => {
  const difficulty = ['easy', 'normal', 'hard'].includes(req.body.difficulty) ? req.body.difficulty : 'normal';
  const pool = difficulty === 'easy' ? figures.filter(f => ['秦始皇','刘邦','曹操','刘备','诸葛亮','李世民','武则天','李白','岳飞','朱元璋','康熙帝','孙中山','鲁迅'].includes(f.name)) : figures;
  const fresh=pool.filter(f=>!req.body.recent?.includes(f.name));
  const choices=fresh.length?fresh:pool;
  const figure=choices[Math.floor(Math.random()*choices.length)];
  for(const [id,g] of games) if(g.status==='finished'||Date.now()-g.createdAt>86400000)games.delete(id);
  const id = randomUUID();
  const game = { id, figure, difficulty, questions: [], log: [], turns: 0, maxTurns: difficulty === 'easy' ? 25 : difficulty === 'hard' ? 15 : 20, hintsUsed: 0, status: 'playing', createdAt: Date.now() };
  const count=[1,2].includes(req.body.rivals)?req.body.rivals:0;
  game.bots=['墨客','神算'].slice(0,count).map((name,style)=>({name,style,pool,trace:[]}));
  games.set(id, game);
  res.json({ gameId: id, maxTurns: game.maxTurns, difficulty, aiConfigured: Boolean(judge), history: safeHistory(game) });
});


routes.set('POST /api/resume',(req,res)=>{
  const g=getGame(req,res);
  if(g)res.json(safeHistory(g));
});

const timeline=['春秋','战国','秦朝 秦末','西汉','新朝','东汉 东汉末年','曹魏 蜀汉 东吴','西晋','东晋','南北朝','隋朝','唐朝 武周','南唐','北宋','南宋','元朝','明朝 明末','清朝','近代中国','现代中国'];
const bands={先秦:[0,1],秦汉:[2,5],汉朝:[3,5],三国:[6,6],宋朝:[13,14],明清:[16,17],近现代:[18,19]};
function localAnswer(f,question){
  const q=normalize(question).replace(/^(请问)?(ta|你|他|她|我|此人|这个人)?(是否|是不是)?(属于|生活在|主要活跃在|出生在|是|在|当过|做过)?(一位|一个|个)?/,'')
    .replace(/[吗么嘛呢]$/,'').replace(/饿的$|的人$|的$/,'').replace(/时期$|(?<=朝|汉|代|国|魏|吴|周)人$/,'');
  const role=({帝王:'皇帝',将军:'将领',大夫:'医学家',医生:'医学家'})[q]||q;
  let yes;
  if(/^(中华)?民国(时期)?$/.test(q)){
    const years=(v)=>Number(String(v).match(/1[89]\d{2}/)?.[0])
    yes=f.era==='近代中国'||(years(f.birth)<=1949&&years(f.death)>=1912)
    if(!yes&&['清朝','现代中国'].includes(f.era)&&!years(f.death))return {verdict:'invalid'}
    return {verdict:yes?'yes':'no'}
  }
  if(/^[男女](性|人|子|生)?$/.test(q))yes=f.gender===q[0];
  else if(q==='文人')yes=f.roles.some(x=>/诗人|文学家|词人|作家/.test(x));
  else if(q==='武将')yes=f.roles.some(x=>/将领|军事统帅/.test(x));
  else if(figures.some(x=>x.roles.includes(role)))yes=f.roles.some(x=>x.startsWith(role));
  else if(figures.some(x=>[x.name,...x.aliases||[]].includes(q)))yes=false;
  else{
    const when=q.match(/(以|之)?(前|后)$/);
    const era=q.replace(/(以|之)?(前|后)$/,'').replace(/^([秦汉隋唐宋元明清])代?$/,'$1朝');
    const index=timeline.findIndex(x=>x.split(' ').includes(f.era));
    const pos=timeline.findIndex(x=>x.split(' ').includes(era));
    const [lo,hi]=Object.hasOwn(bands,era)?bands[era]:[pos,pos];
    if(lo<0||index<0||/出生在/.test(question))return {verdict:'invalid'};
    yes=when?when[2]==='前'?index<lo:index>hi:index>=lo&&index<=hi;

  }
  return {verdict:yes?'yes':'no'};
}
routes.set('POST ' + '/api/ask', async (req, res) => {
  const g = getGame(req, res); if (!g) return;
  if (g.status !== 'playing') return res.status(400).json({ error: '本局已经结束，请开始新游戏。' });
  const question = String(req.body.question || '').trim();
  if (!question || question.length > 180) return res.status(400).json({ error: '请输入 1～180 个字的问题。' });
  if (g.locked||g.turns >= g.maxTurns) return res.status(400).json({ error: '提问次数已用完，请猜测答案或结束本局。' });

  const record=(result,source='local')=>{
    const verdict=['yes','no'].includes(result.verdict)?result.verdict:'invalid'
    const entry={question,verdict,source,turn:verdict==='invalid'?'—':++g.turns};
    if(verdict!=='invalid'){g.questions.push(entry);advance(g)}
    g.log.push(entry);
    res.json({result:entry,history:safeHistory(g)});
  };
  if(/^(请问)?(ta|你|他|她|此人)?(是谁|叫什么名字|叫什么)$/.test(normalize(question)))
    return record({verdict:'invalid'});
  if (isDirectGuess(question)) {
    const result={question,source:'local',verdict:'invalid',turn:'—',message:'猜姓名或别名请用「最终答案」提交。本次不计次数。'}
    return res.json({result,history:safeHistory(g)})
  }
  const ai=judge||req.judge;
  if(!ai)return record(localAnswer(g.figure,question));
  g.pending=true;
  let result;
  try{
    result=await ai(g.figure,question,g.questions);
    if(typeof result?.verdict!=='string')throw new Error('无判定');
  }catch{
    return record(localAnswer(g.figure,question),'fallback');
  }finally{g.pending=false}
  // A remote invalid verdict is a completed decision, not a transport failure.
  return record(result,ai.provider==='remote'?'remote':'deepseek');
});

routes.set('POST ' + '/api/guess', (req, res) => {
  const g = getGame(req, res); if (!g) return;
  if (g.status !== 'playing') return res.status(400).json({ error: '本局已经结束。' });
  const guess = normalize(req.body.guess);
  const accepted = [g.figure.name, ...(g.figure.aliases || [])].some(a => normalize(a) === guess);
  g.status = 'finished';
  g.won = accepted;
  res.json({ correct: accepted, answer: g.figure.name, aliases: g.figure.aliases, reveal: publicFigure(g.figure), history: safeHistory(g), message: accepted ? '恭喜你，猜对了！' : `正确答案是：${g.figure.name}` });
});

routes.set('POST ' + '/api/hint', (req, res) => {
  const g = getGame(req, res); if (!g) return;
  if (g.status !== 'playing') return res.status(400).json({ error: '本局已经结束。' });
  if(g.bots?.length)return res.status(400).json({error:'对战不提供提示'});
  if (g.hintsUsed >= ({easy:3,normal:2,hard:1})[g.difficulty]) return res.status(400).json({ error: '本局提示已用完。' });
  const f = g.figure; g.hintsUsed++;
  const hints = [
    `所处时代：${f.era}。`,
    `主要身份：${f.roles.slice(0, 2).join('、')}。`,
    `相关线索：${f.tags[0] || f.facts[0]}。`
  ];
  g.log.push({hint:hints[g.hintsUsed-1]});
  res.json({ hint: hints[g.hintsUsed - 1], hintsUsed: g.hintsUsed, history: safeHistory(g) });
});

routes.set('POST ' + '/api/give-up', (req, res) => {
  const g = getGame(req, res); if (!g) return;
  if(g.status!=='playing')return res.status(400).json({error:'已结束'});
  g.status = 'finished'; g.won = false;
  res.json({ answer: g.figure.name, reveal: publicFigure(g.figure), history: safeHistory(g) });
});


return routes;
}
