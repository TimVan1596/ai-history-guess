import {readFileSync,writeFileSync} from 'node:fs'
const read=p=>readFileSync(p,'utf8')
const local=`
${read('engine.js').replace('export ','')}
let uid=Date.now()
const savedGames=new Map()
try{const g=JSON.parse(localStorage.getItem('offlineGame'));if(g)savedGames.set(g.id,g)}catch{}
const routes=createGame(${read('data/figures.json')},()=>String(++uid),null,'',savedGames)
async function fetch(url,options={}){
  let status=200,data
  await routes.get((options.method||'GET')+' '+url)(
    {body:JSON.parse(options.body||'{}'),params:{}},
    {status(n){status=n;return this},json(value){data=value}}
  )
  if(data?.gameId||options.body){
    const g=savedGames.get(data?.gameId||JSON.parse(options.body).gameId)
    if(g)try{localStorage.setItem('offlineGame',JSON.stringify(g.status==='playing'?g:null))}catch{}
  }
  return {ok:status===200,json:async()=>data}
}
`
writeFileSync('猜历史人物.html',read('public/index.html')
.replace(/<link .*?>/,()=>'<style>'+read('public/styles.css')+'</style>')
.replace(/<script src=.*<\/script>/,()=>'<script>'+read('public/scene.js')+';(()=>{'+local+read('public/app.js')+'})();</script>'))

const plugin=read('猜历史人物.html')
 .replaceAll('localStorage.', 'window.historyStore.')
 .replace('params:{}','params:{},judge:options.headers?.["X-DeepSeek-Key"]?window.historyJudge.bind(null,options.headers["X-DeepSeek-Key"]):null')
 .replace('</style>',()=>read('utools/layout.css')+'</style>')
 .replace(/<p>长期使用.*?<\/p>/,'<p>密钥仅在本次插件运行期间使用，结束运行后清除。</p>')
 .replace('</body>',`<script>document.querySelector('#settings a').onclick=e=>{e.preventDefault();window.utools.shellOpenExternal('https://platform.deepseek.com/api_keys')}</script></body>`)
writeFileSync('utools/index.html',plugin)
