// claude.ai 밖(GitHub Pages)에서 앱이 쓰는 저장·음성 입력·Claude 연결
'use strict';
{
const CHAT='https://claude.ai/artifact/SBzS3bZoomdvm13N68cDer';
const SDK='https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@0.136.0/+esm';
const MODELS=[['claude-opus-5-6','Opus 5.6 (가장 똑똑함)'],['claude-sonnet-5-6','Sonnet 5.6 (중간)'],['claude-haiku-5-5','Haiku 5.5 (가장 저렴함)']];

// ---- 저장: 이 휴대폰의 IndexedDB ----
const open=new Promise((ok,no)=>{const q=indexedDB.open('haru',1);q.onupgradeneeded=()=>{q.result.createObjectStore('docs');q.result.createObjectStore('conf')};q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const tx=async(s,mode,f)=>{const d=await open;return new Promise((ok,no)=>{const t=d.transaction(s,mode),r=f(t.objectStore(s));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error)})};
const snap=(id,v)=>({id,exists:!!v,data:()=>v,metadata:{fromCache:false}});
const col={
  doc:id=>({get:async()=>snap(id,await tx('docs','readonly',s=>s.get(id))),set:v=>tx('docs','readwrite',s=>s.put(v,id))}),
  orderBy:()=>({limit:()=>({get:async()=>{const[k,v]=await Promise.all([tx('docs','readonly',s=>s.getAllKeys()),tx('docs','readonly',s=>s.getAll())]);return{docs:k.map((x,i)=>snap(x,v[i])),metadata:{fromCache:false}}}})})};
navigator.storage?.persist?.().catch(()=>{});

// ---- 설정: API 키와 모델 (이 휴대폰에만 저장) ----
let conf={key:'',model:MODELS[0][0]};
const confP=tx('conf','readonly',s=>s.get('api')).then(v=>{if(v)conf={...conf,...v}},()=>{});
const saveConf=()=>tx('conf','readwrite',s=>s.put(conf,'api'));

// ---- Claude: 공식 SDK로 직접 연결 ----
let sdk=null,A=null;
async function client(){
  await confP;if(!conf.key)throw{code:'no_key'};
  try{A=await(sdk??=import(SDK))}catch{sdk=null;throw{code:'upstream_error'}}
  return new A.default({apiKey:conf.key,dangerouslyAllowBrowser:true});
}
function fail(e){
  if(e?.code&&!(e instanceof Error))return e;
  if(e instanceof A.APIUserAbortError)return{code:'cancelled'};
  if(e instanceof A.AuthenticationError||e instanceof A.PermissionDeniedError)return{code:'bad_key'};
  if(e instanceof A.RateLimitError)return{code:'rate_limited'};
  if(e instanceof A.APIError&&(e.error?.error?.type==='billing_error'||/credit balance/i.test(e.message)))return{code:'billing'};
  return{code:'upstream_error'};
}
async function sample(input,o={}){
  const c=await client();
  try{
    const req={model:conf.model,max_tokens:64000,output_config:{effort:'low'},messages:typeof input==='string'?[{role:'user',content:input}]:input};
    // 안전 필터가 잘못 거절하면 서버가 다른 모델로 이어서 답한다 (Haiku는 지원하지 않음)
    if(!conf.model.includes('haiku'))Object.assign(req,{betas:['server-side-fallback-2026-07-01'],fallbacks:'default'});
    const st=c.beta.messages.stream(req,{signal:o.signal});let all='';
    st.on('text',d=>{all+=d;o.onText?.({text:all,delta:d})});
    const m=await st.finalMessage();
    if(m.stop_reason==='refusal')throw{code:'refused'};
    const text=m.content.filter(b=>b.type==='text').map(b=>b.text).join('');
    if(!text.trim())throw{code:'empty_completion'};
    return{text,truncated:m.stop_reason==='max_tokens'};
  }catch(e){throw fail(e)}
}
sample.json=async(input,o)=>{
  const{text,truncated}=await sample(input,o),i=text.search(/[[{]/),j=Math.max(text.lastIndexOf('}'),text.lastIndexOf(']'));
  if(truncated||i<0)throw{code:'invalid_json'};
  try{return JSON.parse(text.slice(i,j+1))}catch{throw{code:'invalid_json'}}
};

// ---- 말하기: 브라우저 음성 인식 ----
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
function dictation(){
  if(!SR)return null;
  let p=()=>{},f=()=>{},s=()=>{},rec=null;
  return{onPartial:x=>{p=x},onFinal:x=>{f=x},onState:x=>{s=x},
    start:()=>new Promise((ok,no)=>{
      rec=new SR();rec.lang='en-US';rec.interimResults=true;rec.continuous=false;
      rec.onstart=()=>{s({state:'listening'});ok()};
      rec.onresult=e=>{let live='';for(let i=e.resultIndex;i<e.results.length;i++){const r=e.results[i];if(r.isFinal)f({text:r[0].transcript});else live+=r[0].transcript}if(live)p({text:live})};
      rec.onerror=e=>no({code:/not-allowed|service/.test(e.error)?'not_granted':'dismissed'});
      rec.onend=()=>s({state:'idle'});rec.start()}),
    stop:async()=>rec?.stop()};
}

// ---- 키 없이 바로 들을 수 있는 기본 숙어 (단계마다 5개) ----
const B=[[['take a break','잠깐 쉬다',"Let's take a break."],['good job','잘했어요','Good job today!'],['no problem','괜찮아요',"No problem. It's easy."],['see you later','나중에 봐요','See you later, Tom.'],['of course','물론이죠','Of course you can.']],
[['hurry up','서두르다','Hurry up, we are late.'],['calm down','진정하다','Please calm down.'],['right away','바로, 즉시',"I'll do it right away."],['take care','몸조심하다, 잘 지내다','Take care and see you soon.'],['by the way','그런데 말이야','By the way, where is Anna?']],
[['run out of','다 떨어지다','We ran out of milk.'],['figure out','알아내다',"I can't figure out this map."],['hang out','어울려 놀다','We hung out at the park.'],['look forward to','기대하다','I look forward to the trip.'],['get along with','잘 지내다','I get along with my coworkers.']],
[['call it a day','하루 일을 마치다',"I'm tired. Let's call it a day."],['on the same page','같은 생각이다',"Let's make sure we're on the same page."],['hit the road','길을 나서다','We should hit the road before six.'],['keep me posted','계속 소식을 알려 주다','Keep me posted on the results.'],['a piece of cake','아주 쉬운 일','The test was a piece of cake.']],
[['cut corners','대충 처리하다',"We can't cut corners on safety."],['the elephant in the room','다들 알지만 말하지 않는 문제',"Let's talk about the elephant in the room."],['play it by ear','상황을 보며 정하다',"I have no plan. Let's play it by ear."],['go the extra mile','기대 이상으로 노력하다','She always goes the extra mile for clients.'],['bite the bullet','이를 악물고 하다','I bit the bullet and called him.']],
[['move the goalposts','중간에 기준을 바꾸다','They keep moving the goalposts on this deal.'],['a double-edged sword','양날의 검','Fame can be a double-edged sword.'],['throw someone under the bus','남에게 책임을 떠넘기다','He threw his team under the bus.'],['read between the lines','숨은 뜻을 읽다','Read between the lines and you will see the problem.'],['the ball is in your court','이제 당신이 결정할 차례다','We made our offer. The ball is in your court.']]];
const starter=level=>B.slice(Math.max(0,level-1),level+2).flat().map(([en,ko,ex])=>({en,ko,ex,exKo:''}));

// ---- 앱 화면에 끼워 넣는 부분 ----
window.HARU={starter,hasKey:()=>!!conf.key,
  chatNote:(h,openSet)=>conf.key?null:h('div',{class:'sheet'},h('h3',{},'API 키 없이 통화·대화하려면'),h('p',{},'claude.ai에 만들어 둔 페이지에서 Claude 계정으로 대화할 수 있습니다. 앱 안에서 대화하려면 API 키가 필요합니다.'),
    h('div',{class:'row',style:'margin-top:10px'},h('button',{class:'main',onclick:()=>window.open(CHAT,'_blank','noopener')},'claude.ai에서 대화'),h('button',{class:'plain',onclick:openSet},'API 키 넣기'))),
  settings:(h,redraw)=>{
    const inp=h('input',{id:'api-key',type:'password',autocomplete:'off',autocapitalize:'off',placeholder:conf.key?'저장되어 있음':'sk-ant-...',class:'keybox'});
    return h('div',{},h('h3',{},'앱 안에서 대화하기'),h('p',{class:'mute'},'Claude Console에서 만든 API 키를 넣으면 앱 안에서 바로 대화합니다. 쓴 만큼 Claude 구독과 별도로 요금이 나옵니다. 키는 이 휴대폰에만 저장되고 Claude 서버로만 보냅니다.'),
      h('label',{for:'api-key',class:'mute'},'API 키'),h('div',{class:'row'},h('div',{style:'flex:1 1 180px'},inp),h('button',{class:'main',onclick:async()=>{const v=inp.value.trim();if(!v)return;conf.key=v;await saveConf();redraw()}},'저장'),conf.key&&h('button',{class:'quiet',onclick:async()=>{conf.key='';await saveConf();redraw()}},'키 지우기')),
      h('label',{for:'model',class:'mute'},'대화할 Claude 모델'),h('select',{id:'model',onchange:e=>{conf.model=e.target.value;saveConf()}},MODELS.map(([v,t])=>h('option',{value:v,selected:conf.model===v},t))));
  }};
window.claude={use:async n=>{if(n==='db')return{collection:()=>col};if(n==='user')return{id:async()=>'me'};if(n==='sample'){await confP;return sample}if(n==='dictation')return dictation();return null}};
if('serviceWorker'in navigator&&isSecureContext)navigator.serviceWorker.register('sw.js').catch(()=>{});
}
