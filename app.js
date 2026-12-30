{
const $=s=>document.querySelector(s),PWA=window.HARU;
// 모든 외부 텍스트는 textContent로만 넣는다
const h=(tag,p={},...kids)=>{const e=document.createElement(tag);for(const[k,v]of Object.entries(p||{})){if(k==='spellcheck'){e.spellcheck=v;continue}if(v==null||v===false)continue;if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(k==='class')e.className=v;else if(k in e&&!k.includes('-'))e[k]=v;else e.setAttribute(k,v)}e.append(...kids.flat(9).filter(x=>x!=null&&x!==false));return e};

const LEVELS=[
 {n:'완전 기초',d:'단어 몇 개로 답하기',p:'ABSOLUTE BEGINNER (pre-A1). Use only the most common 300 words, present tense, ONE sentence of at most 6 words, then one very easy question that can be answered with one or two words. Accept Korean or single-word answers happily.',w:'pre-A1: the most basic everyday words; sentence of 3-5 words'},
 {n:'초급',d:'짧은 문장으로 말하기',p:'BEGINNER (A1). Very simple sentences of at most 9 words, basic vocabulary, one simple question. At most 2 sentences.',w:'A1: basic everyday words; sentence of 5-7 words'},
 {n:'초중급',d:'일상 이야기 나누기',p:'ELEMENTARY (A2). Everyday vocabulary, simple past and future allowed, 2 short sentences including one question.',w:'A2: common everyday words and simple phrasal verbs'},
 {n:'중급',d:'의견과 이유 말하기',p:'INTERMEDIATE (B1-B2). Natural everyday English, common phrasal verbs, 2-3 sentences. Ask for opinions and reasons.',w:'B1-B2: useful conversational words, phrasal verbs and collocations'},
 {n:'고급',d:'원어민 속도와 표현',p:'ADVANCED (C1). Natural native-like English with idioms and nuance, 2-4 sentences. Challenge vague statements and go deeper.',w:'C1: idioms, nuanced vocabulary, native-like collocations'},
 {n:'숙련자',d:'토론·협상·뉘앙스까지',p:'EXPERT (C2). Speak exactly as with an educated native speaker: sophisticated vocabulary, humour, debate, negotiation. Take opposing positions and push for precision. In feedback, focus on register, nuance and elegance, not only on errors.',w:'C2: sophisticated, precise vocabulary and idiomatic expressions educated native speakers use'}];
const TOPICS=['자유 대화','일상','여행','회사·업무','음식·식당','취미','쇼핑','면접·자기소개'];

let day=today(),tab='memo',S={level:0,speak:false,rate:1,drv:{src:'today',reps:2,ko:true,ex:true,mix:false}},W={},C={},R={},P={},col=null,sample=null,tts=null,dict=null,ready=false,saveFail=false,quiz=null,topic=TOPICS[0],draft='',busy=null,ctl=null,loadErr='',genErr='',sumErr='',working='',shown=new Set(),heard=false,pick=false;
const sampleP=window.claude?.use?window.claude.use('sample').then(x=>sample=x,()=>null):Promise.resolve(null);

function today(d=new Date()){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
const dt=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const gap=s=>Math.round((dt(day)-dt(s))/864e5);
const nice=s=>dt(s).toLocaleDateString('ko-KR',{month:'long',day:'numeric',weekday:'short'});
const str=x=>typeof x==='string'?x.trim():'';
const arr=x=>Array.isArray(x)?x:[];
const chat=()=>C[day]??={date:day,msgs:[]};
const COPY={not_granted:'Claude 사용이 허용되지 않았습니다. 페이지를 다시 열고 허용을 눌러 주세요.',sampling_disabled:'이 계정에서는 Claude를 사용할 수 없습니다.',rate_limited:'사용 한도에 도달했습니다. 잠시 뒤에 다시 시도해 주세요.',session_expired:'로그인이 만료되었습니다. claude.ai에 다시 로그인해 주세요.',invalid_json:'답변 형식이 올바르지 않습니다. 다시 시도해 주세요.',refused:'이 내용에는 답할 수 없습니다. 다르게 말해 보세요.',no_key:'앱 안에서 대화하려면 설정에서 API 키를 넣어 주세요.',bad_key:'API 키가 맞지 않습니다. 설정에서 다시 넣어 주세요.',billing:'API 잔액이 부족합니다. Claude Console에서 충전해 주세요.',none:'claude.ai에 로그인한 상태로 열어야 Claude와 대화할 수 있습니다.'};
const why=e=>COPY[e?.code]||'연결이 끊겼습니다. 다시 시도해 주세요.';
async function ai(){await sampleP;if(!sample)throw{code:'none'};return sample}

// ---------- 저장 (문서마다 한 번에 하나씩) ----------
const chain={};
function save(id,get){
  if(!col)return;
  const q=chain[id]??={run:false,again:false};
  if(q.run){q.again=true;return}
  q.run=true;
  (async()=>{do{q.again=false;try{await col.doc(id).set(JSON.parse(JSON.stringify(get())));if(saveFail){saveFail=false;draw()}}catch{if(!saveFail){saveFail=true;draw()}}}while(q.again);q.run=false})();
}
const saveW=d=>save('w-'+d,()=>W[d]),saveC=()=>{const d=day;save('c-'+d,()=>C[d])},saveR=()=>{const d=day;save('s-'+d,()=>R[d])},saveS=()=>save('settings',()=>S);
const limit=(p,ms)=>Promise.race([p,new Promise((_,r)=>setTimeout(()=>r({code:'timeout'}),ms))]);
async function load(){
  loadErr='';
  try{
    if(!col){
      const[db,user]=await limit(Promise.all([window.claude?.use?.('db'),window.claude?.use?.('user')]),70000);
      const id=await user?.id();
      if(db&&id)col=db.collection('data/users/'+id);
    }
    if(col){
      const read=async()=>limit(Promise.all([col.orderBy('date','desc').limit(900).get(),col.doc('settings').get()]),15000);
      let[q,s]=await read();
      if(q.metadata?.fromCache||s.metadata?.fromCache){await new Promise(r=>setTimeout(r,1500));[q,s]=await read()}
      if(q.metadata?.fromCache)throw 0;
      const w={},c={},r={},p={};
      for(const d of q.docs){const v=JSON.parse(JSON.stringify(d.data()));if(!v.date)continue;({w,c,s:r,p}[d.id[0]]||{})[v.date]=v}
      W=w;C=c;R=r;P=p;
      if(s.exists)S={...S,...s.data()};
      S.level=Math.min(LEVELS.length-1,Math.max(0,S.level|0));
    }
    ready=true;
  }catch{loadErr='기록을 불러오지 못했습니다. 저장된 내용은 그대로 있습니다.'}
  draw();
}

// ---------- 소리 ----------
function say(text){
  heard=true;
  if(tts){tts.speak(text.slice(0,1900),{language:'en',rate:S.rate}).catch(()=>{});return}
  if(window.speechSynthesis){speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=S.rate;speechSynthesis.speak(u)}
}
function hush(){try{tts?.stop()}catch{}window.speechSynthesis?.cancel()}
const canSay=()=>tts||window.speechSynthesis;

// ---------- 암기 ----------
const items=w=>w?[...w.words,w.sentence]:[];
async function makeWords(){
  if(working)return;working='words';genErr='';draw();
  const d=day;
  try{
    const s=await ai(),L=LEVELS[S.level];
    const used=Object.keys(W).sort().reverse().slice(0,60).flatMap(k=>W[k].words.map(x=>x.en));
    const v=await s.json(`Choose today's memorisation set for a Korean adult learning spoken English.
Level ${L.w}.
Pick 5 words or short expressions that are genuinely useful in conversation, varied in part of speech, plus 1 complete natural sentence worth memorising whole (use one of the words if it fits).
Do NOT use any of these already studied: ${used.join(', ')||'(none)'}.
Date: ${d}.
Reply with only JSON:
{"words":[{"en":"","ipa":"/.../","pos":"Korean part of speech, e.g. 동사","ko":"concise Korean meaning","ex":"short example sentence at this level containing the word","exKo":"Korean translation"}],"sentence":{"en":"","ko":"Korean translation","tip":"when to use it, one short Korean sentence"}}`,{cache:false});
    const words=arr(v?.words).map(x=>({en:str(x?.en),ipa:str(x?.ipa),pos:str(x?.pos),ko:str(x?.ko),ex:str(x?.ex),exKo:str(x?.exKo)})).filter(x=>x.en&&x.ko).slice(0,5);
    const z=v?.sentence,sentence={en:str(z?.en),ko:str(z?.ko),tip:str(z?.tip),full:true};
    if(words.length<5||!sentence.en||!sentence.ko)throw{code:'invalid_json'};
    W[d]={date:d,level:S.level,words,sentence};saveW(d);
  }catch(e){genErr=why(e)}
  working='';draw();
}
function due(){
  const out=[];
  for(const d of Object.keys(W).sort().reverse()){const g=gap(d);if(g<1)continue;for(const it of items(W[d]))if(it.last!==day&&(it.ok===false||[1,3,7,14,30].includes(g)))out.push({it,d})}
  return out.slice(0,12);
}
const norm=s=>s.toLowerCase().replace(/[’‘]/g,"'").replace(/[^a-z0-9' ]+/g,' ').replace(/'/g,'').replace(/\s+/g,' ').trim();
function blank(it){const i=it.ex?.toLowerCase().indexOf(it.en.toLowerCase());return i>=0?it.ex.slice(0,i)+'_____'+it.ex.slice(i+it.en.length):''}
function startQuiz(list){quiz={list,i:0,got:0,res:null};draw();$('#answer')?.focus()}
function check(){
  const q=quiz.list[quiz.i],v=$('#answer').value;if(!norm(v))return;
  const ok=norm(v)===norm(q.it.en);
  q.it.ok=ok;q.it.last=day;if(ok)quiz.got++;quiz.res={ok,v};saveW(q.d);draw();$('#next')?.focus();
}
function quizView(){
  const n=quiz.list.length;
  if(quiz.i>=n)return h('div',{class:'roll'},h('h2',{},`${n}개 중 ${quiz.got}개를 맞혔습니다`),h('p',{class:'lead'},quiz.got===n?'모두 외웠습니다. 대화에서 직접 써 보세요.':'틀린 것은 내일 복습에 다시 나옵니다.'),
    h('div',{class:'sheet'},h('ul',{class:'words'},quiz.list.map(({it})=>h('li',{},h('span',{class:'en'},it.en),h('span',{class:it.ok?'':'no'},it.ok?'맞음':'다시'))))),
    h('div',{class:'row'},h('button',{class:'main',onclick:()=>{quiz=null;tab='chat';draw()}},'대화하러 가기'),h('button',{onclick:()=>{quiz=null;draw()}},'카드로 돌아가기')));
  const{it}=quiz.list[quiz.i],r=quiz.res,b=blank(it);
  const right=new Set(norm(r?.v||'').split(' '));
  return h('div',{class:'roll'},h('h2',{},`${quiz.i+1} / ${n}`),h('div',{class:'sheet'},
    h('p',{class:'ko'},it.ko),!it.full&&b&&h('p',{class:'en'},b),!it.full&&it.exKo&&h('p',{class:'mute'},it.exKo),
    h('form',{onsubmit:e=>{e.preventDefault();if(!r)check()}},
      h('label',{for:'answer',class:'mute'},it.full?'영어 문장 전체를 써 보세요':'영어로 써 보세요'),
      h('input',{id:'answer',type:'text',autocomplete:'off',autocapitalize:'off',autocorrect:'off',spellcheck:false,value:r?r.v:'',disabled:!!r}),
      r?[h('p',{class:r.ok?'ko':'no'},r.ok?'맞았습니다':'정답을 확인하세요'),!r.ok&&h('p',{class:'en ko'},it.en.split(' ').flatMap(w=>[right.has(norm(w))?w:h('mark',{},w),' ']))]:null,
      h('div',{class:'row',style:'margin-top:12px'},r?h('button',{type:'button',id:'next',class:'main',onclick:()=>{quiz.i++;quiz.res=null;draw();$('#answer')?.focus()}},'다음'):h('button',{class:'main'},'확인'),
        canSay()&&h('button',{type:'button',class:'plain',onclick:()=>say(it.en)},'듣기'),h('button',{type:'button',class:'quiet',onclick:()=>{quiz=null;draw()}},'그만하기')))));
}
function card(it,i,d){
  const open=shown.has(i);
  return h('article',{class:'card'},h('div',{class:'body'},
    h('span',{class:'mute'},it.full?'오늘의 문장':[it.pos,it.ipa].filter(Boolean).join('  ')),
    h('p',{class:'en word'+(it.full||it.en.length>14?' long':'')},it.en),
    open?[h('p',{class:'ko'},it.ko),it.full?h('p',{class:'mute'},it.tip):[h('p',{class:'en'},it.ex),h('p',{class:'mute'},it.exKo)]]:h('button',{class:'plain',onclick:()=>{shown.add(i);draw()}},'뜻 보기')),
    h('div',{class:'foot'},canSay()&&h('button',{class:'plain',onclick:()=>say(it.full||!open||!it.ex?it.en:it.en+'. '+it.ex)},'듣기'),
      h('button',{class:it.known?'done':'plain','aria-pressed':String(!!it.known),onclick:()=>{it.known=!it.known;saveW(d);draw()}},'외웠어요')));
}
function memo(){
  if(quiz)return quizView();
  const w=W[day],rev=due(),review=rev.length>0&&h('div',{class:'sheet'},h('h3',{},`복습할 표현 ${rev.length}개`),h('p',{},'지난 날 외운 것 중 잊기 쉬운 것만 골랐습니다.'),h('button',{class:'main',onclick:()=>startQuiz(rev)},'복습 시작'));
  if(!w)return h('div',{class:'roll'},h('h2',{},'오늘 외울 단어 5개와 문장 1개'),h('p',{class:'lead'},'내 단계에 맞춰 Claude가 고릅니다. 이미 외운 단어는 다시 나오지 않습니다.'),
    h('div',{class:'sheet'},h('h3',{},'내 단계'),levels(),h('div',{class:'row',style:'margin-top:14px'},h('button',{class:'main',disabled:working==='words',onclick:makeWords},working==='words'?'고르는 중입니다…':'오늘의 단어 받기')),genErr&&h('p',{class:'no',role:'alert'},genErr)),review);
  const all=items(w),k=all.filter(x=>x.known).length;
  const deck=h('div',{class:'deck',id:'deck',tabIndex:0,'aria-label':'오늘의 카드',onkeydown:e=>{const s={ArrowLeft:-1,ArrowRight:1}[e.key];if(s){e.preventDefault();step(s)}}},all.map((x,i)=>card(x,i,day)));
  const step=s=>deck.scrollBy({left:s*(deck.firstChild.offsetWidth+14)});
  return h('div',{class:'roll'},h('h2',{},k===6?'오늘 카드를 모두 외웠습니다':`오늘 카드 6장 중 ${k}장 외움`),deck,
    h('div',{class:'steps'},h('button',{onclick:()=>step(-1)},'이전'),h('button',{onclick:()=>step(1)},'다음')),
    h('div',{class:'sheet'},h('h3',{},'외웠는지 확인하기'),h('p',{},'한국어 뜻만 보고 영어로 써 봅니다.'),h('button',{class:'main',onclick:()=>startQuiz(all.map(it=>({it,d:day})))},'시험 보기')),review);
}

// ---------- 대화 ----------
function levels(){return h('div',{class:'levels'},LEVELS.map((l,i)=>h('button',{type:'button','aria-pressed':String(S.level===i),onclick:()=>{S.level=i;saveS();draw()}},h('b',{},`${i+1}단계 ${l.n}`),h('span',{},l.d))))}
const rules=t=>`You are a warm, curious English conversation partner for a Korean adult learner. This is spoken-style practice.
LEVEL - ${LEVELS[S.level].p}
TOPIC (in Korean): ${t}.
${W[day]?`Today's memorised expressions: ${items(W[day]).map(x=>x.en).join(' | ')}. When natural, give the learner a chance to use one of them.`:''}
RULES
- The reply is in English only, follows the LEVEL strictly, and ends with one question.
- Do not correct mistakes inside the reply; corrections go only in the feedback.
- If the learner writes Korean or mixes it in, understand it and put the English they needed in "better".
- Messages may come from voice input: ignore capitalisation and punctuation.
- Be honest: do not call something correct if it is not, and do not invent errors.
OUTPUT, always exactly: the reply, then a new line with @@FEEDBACK@@, then one JSON object:
{"status":"good" or "fix","better":"the learner's last message in correct, natural English at their level","notes":["at most 2 short explanations in Korean of the most important point"],"ko":"natural Korean translation of your reply","hints":["two different short example answers in English to your question, at this level"]}
For the opening message use status "good", better "" and notes [].`;
function parse(t){
  const i=t.indexOf('@@');const reply=(i<0?t:t.slice(0,i)).trim();let f=null;
  if(i>=0){const a=t.indexOf('{',i),b=t.lastIndexOf('}');if(a>0&&b>a)try{const j=JSON.parse(t.slice(a,b+1));f={heard:str(j.heard),status:j.status==='fix'?'fix':'good',better:str(j.better),notes:arr(j.notes).map(str).filter(Boolean).slice(0,3),ko:str(j.ko),hints:arr(j.hints).map(str).filter(Boolean).slice(0,2)}}catch{}}
  return{reply,f};
}
// Claude에게 다음 말을 받아 저장한다 (글자 대화와 통화가 함께 쓴다)
async function converse({open,call:me,onText,signal}){
  const c=chat(),s=await ai();
  if(me)signal=(me.ctl=new AbortController()).signal;
  const start=c.msgs.map(m=>!!m.open).lastIndexOf(true),t=open?topic:c.msgs[start]?.topic||topic;
  let ctx=open?[]:c.msgs.slice(start);
  if(ctx.length>40){ctx=ctx.slice(-40);while(ctx.length&&ctx[0].role!=='assistant')ctx.shift()}
  const lu=c.msgs[c.msgs.length-1];
  const turns=[{role:'user',content:rules(t)+(me?CALLRULE:'')+'\n\nStart the conversation now with a friendly opening.'+(me?' You are answering the phone.':'')},...ctx.map(m=>({role:m.role,content:m.text}))];
  if(!open)turns[turns.length-1].content+=(lu.alts?.length?`\n\n[Speech recognition alternatives: ${lu.alts.map(a=>JSON.stringify(a)).join(', ')}]`:'')+(lu.korean?'\n\n[The learner chose to say this in Korean. Teach the English through "better" and continue in English.]':'')+'\n\n[Keep the output format: reply, @@FEEDBACK@@, JSON about the message above.]';
  const{text}=await s(turns,{cache:false,signal,effort:'low',onText});
  const{reply,f}=parse(text);if(!reply)throw{code:'empty'};
  const m={role:'assistant',text:reply,level:S.level};if(me)m.call=true;
  if(open){m.open=true;m.topic=t}
  if(f){m.ko=f.ko;m.hints=f.hints;if(!open&&lu?.role==='user'){if(me&&f.heard&&!lu.korean)lu.text=f.heard;if(f.better||f.notes.length)lu.fb={status:f.status,better:f.better,notes:f.notes}}}
  if(lu)delete lu.alts;
  if(me&&!on(me))throw{code:'cancelled'};
  c.msgs.push(m);if(c.msgs.length>300&&!me)c.msgs.splice(0,c.msgs.length-300);
  saveC();return m;
}
async function turn(open){
  if(busy)return;
  hush();busy={text:'',err:''};ctl=new AbortController();const my=busy;draw();
  try{
    const m=await converse({open,signal:ctl.signal,onText:({text})=>{my.text=parse(text).reply.replace(/@$/,'');const e=$('#live');if(e){e.textContent=my.text||'…';bottom()}}});
    busy=null;draw();bottom();if(S.speak)say(m.text);
  }catch(e){busy=null;chatErr=e?.code==='cancelled'?'':why(e);draw();bottom()}
}
let chatErr='';
function send(text){text=text.trim();if(!text||busy)return;chatErr='';chat().msgs.push({role:'user',text:text.slice(0,2000)});draft='';saveC();turn(false);bottom()}
const bottom=()=>{const e=$('#talk');if(e)e.scrollTop=e.scrollHeight};
const usedWords=()=>{const said=' '+norm(chat().msgs.filter(m=>m.role==='user').map(m=>m.text).join(' '))+' ';return(W[day]?.words||[]).map(w=>({en:w.en,on:norm(w.en).split(' ').every(p=>said.includes(' '+(p.length>4?p.slice(0,-1):p)))}))};
function bubble(m,i,last){
  if(m.role==='user'){const f=m.fb;return h('div',{class:'msg me'},h('div',{class:'say'},m.text),f&&h('div',{class:'fb'},
    f.status==='fix'?[h('p',{class:'mute'},'이렇게 말하면 더 좋아요'),h('p',{class:'fix en'},f.better)]:[h('p',{},h('mark',{},'잘 말했어요')),f.better&&norm(f.better)!==norm(m.text)&&h('p',{class:'en'},f.better)],
    f.notes?.length>0&&h('ul',{},f.notes.map(n=>h('li',{},n))),f.better&&canSay()&&h('button',{class:'quiet',onclick:()=>say(f.better)},'고친 문장 듣기')))}
  const easy=(m.level??S.level)<2,ko=m.showKo??easy,hi=last&&(m.showHint??easy);
  return h('div',{class:'msg'},h('div',{class:'say'},m.text),ko&&m.ko&&h('p',{class:'tr'},m.ko),
    h('div',{class:'tools'},canSay()&&h('button',{onclick:()=>say(m.text)},'듣기'),m.ko&&h('button',{onclick:()=>{m.showKo=!ko;keep()}},ko?'해석 숨기기':'해석 보기'),last&&m.hints?.length>0&&h('button',{onclick:()=>{m.showHint=!hi;keep()}},hi?'답변 예시 숨기기':'답변 예시')),
    hi&&m.hints?.map(x=>h('button',{class:'hint',onclick:()=>{draft=x;draw();$('#draft').focus()}},x)));
}
function keep(){const y=$('#talk').scrollTop;draw();$('#talk').scrollTop=y}
function chatView(){
  if(call)return callView();if(lastCall)return callResult();
  const c=chat(),n=c.msgs.length;
  if((!n||pick)&&!busy)return h('div',{class:'roll'},h('h2',{},'Claude와 영어로 대화하기'),h('p',{class:'lead'},'전화를 걸면 Claude가 먼저 말합니다. 버튼을 누르지 않고 말로만 주고받고, 고칠 점은 끊은 뒤에 보여 줍니다.'),
    h('div',{class:'sheet'},h('h3',{},'대화 단계'),levels(),h('h3',{},'주제'),h('div',{class:'topics'},TOPICS.map(t=>h('button',{'aria-pressed':String(topic===t),onclick:()=>{topic=t;draw()}},t))),
      h('button',{class:'main huge',style:'margin-top:16px',onclick:()=>{pick=false;startCall()}},'전화 걸기'),h('div',{class:'row',style:'margin-top:10px'},h('button',{class:'plain',onclick:()=>{pick=false;chatErr='';turn(true)}},'글자로 대화'),n>0&&h('button',{class:'plain',onclick:()=>{pick=false;draw();bottom()}},'하던 대화로')),chatErr&&h('p',{class:'no',role:'alert'},chatErr)),PWA?.chatNote?.(h,openSet));
  const uw=usedWords(),wait=!busy&&c.msgs[n-1]?.role==='user';
  const ta=h('textarea',{id:'draft',rows:1,placeholder:'영어로 쓰기','aria-label':'내 말',value:draft,oninput:e=>{draft=e.target.value;grow(e.target)},onkeydown:e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&matchMedia('(hover:hover)').matches){e.preventDefault();send(ta.value)}}});
  return[h('div',{class:'bar'},h('button',{class:'main',disabled:!!busy,onclick:startCall},'전화'),h('button',{onclick:openSet},`${S.level+1}단계`),h('button',{disabled:!!busy,onclick:()=>{pick=true;draw()}},'새 주제'),canSay()&&h('button',{'aria-pressed':String(S.speak),class:S.speak?'done':'',onclick:()=>{S.speak=!S.speak;if(!S.speak)hush();saveS();keep()}},S.speak?'읽기 켜짐':'읽기 꺼짐')),
    h('div',{class:'roll',id:'talk'},uw.length>0&&h('p',{class:'lead',style:'font-size:15px'},'오늘 단어를 써 보세요: ',uw.flatMap((w,i)=>[i?', ':'',w.on?h('mark',{},w.en):h('span',{class:'en'},w.en)])),
      c.msgs.map((m,i)=>bubble(m,i,i===n-1&&!busy)),busy&&h('div',{class:'msg'},h('div',{class:'say',id:'live'},busy.text||'생각하는 중…')),
      wait&&h('div',{class:'row'},h('span',{role:'alert'},chatErr||'답변을 받지 못했습니다.'),h('button',{class:'main',onclick:()=>{chatErr='';turn(false)}},'다시 받기')),
      !wait&&chatErr&&h('p',{role:'alert'},chatErr)),
    h('form',{class:'composer',onsubmit:e=>{e.preventDefault();if(busy)ctl.abort();else{if(mic.on)micStop();send(ta.value)}}},
      (SR||dict)&&!busy&&h('button',{type:'button',id:'mic',class:mic.on?'live':'',onclick:micToggle},mic.on?'그만':'말하기'),ta,h('button',{class:'main'},busy?'멈춤':'보내기'))];
}
const grow=e=>{e.style.height='48px';e.style.height=Math.min(130,e.scrollHeight+3)+'px'};
const mic={on:false,base:''};
function micStop(){mic.on=false;if(mic.ear)mic.ear.submit();else dict?.stop().catch(()=>{})}
function micToggle(){
  if(mic.on){micStop();return}
  hush();mic.base=draft?draft.trim()+' ':'';
  if(SR&&!mic.no){
    const put=t=>{draft=mic.base+t;const e=$('#draft');if(e){e.value=draft;grow(e)}};
    mic.on=true;chatErr='';mic.ear=listen({onLive:put});keep();
    mic.ear.promise.then(r=>{if(r?.text)put(r.text)},e=>{if(e.code==='mic_no'&&dict)mic.no=true;chatErr=why(e)}).then(()=>{mic.on=false;mic.ear=null;if(tab==='chat'&&$('#talk'))keep()});
    return;
  }
  dict.start().catch(e=>{mic.on=false;if(e?.code==='not_granted')dict=null;chatErr=dict?'':'마이크를 쓸 수 없습니다. 키보드의 마이크로 말하거나 직접 써 주세요.';keep()});
}
function wireMic(d){
  dict=d;
  const put=t=>{draft=t;const e=$('#draft');if(e){e.value=t;grow(e)}};
  d.onPartial(({text})=>{if(mic.on)put(mic.base+text)});
  d.onFinal(({text})=>{if(!mic.on&&!$('#draft'))return;mic.base+=text.trim()+' ';put(mic.base)});
  d.onState(({state})=>{mic.on=state==='listening';const b=$('#mic');if(b){b.textContent=mic.on?'그만':'말하기';b.className=mic.on?'live':''}});
}

// ---------- 목소리 듣기 ----------
const SR=window.SpeechRecognition||window.webkitSpeechRecognition,ANDROID=/Android/i.test(navigator.userAgent);
const PAUSE=[['짧게',900,0],['보통',1700,1500],['길게',3000,3500]];
const pauseSet=()=>S.pause??(S.level<2?2:1);
// 말이 끝날 때까지 듣고 {text, alts}를 준다. 안드로이드는 잠깐 쉬면 인식이 저절로 끝나므로 다시 켜서 이어 듣는다
function listen({lang='en-US',onLive=()=>{},onSound=()=>{}}={}){
  let rec=null,done=false,timer=null,guard=null,cur='',curAlts=[],finish,failed;
  const segs=[],alts=[],[,quiet,extra]=PAUSE[pauseSet()];
  const promise=new Promise((ok,no)=>{finish=ok;failed=no});
  const all=()=>[...segs,cur].filter(Boolean).join(' ').trim();
  const end=v=>{if(done)return;done=true;clearTimeout(timer);clearTimeout(guard);try{rec?.abort()}catch{}finish(v)};
  const take=()=>{if(cur){segs.push(cur);curAlts.forEach(a=>{if(a&&a!==cur&&!alts.includes(a))alts.push(a)})}cur='';curAlts=[]};
  const submit=()=>{take();end({text:segs.join(' ').trim(),alts:alts.slice(0,6)})};
  function start(){
    const r=rec=new SR();r.lang=lang;r.interimResults=true;r.continuous=!ANDROID;r.maxAlternatives=5;
    r.onspeechstart=()=>{if(done||rec!==r)return;clearTimeout(timer);onSound()};
    r.onresult=e=>{
      if(done||rec!==r)return;clearTimeout(timer);
      const rs=[...e.results];
      cur=rs.map(x=>x[0].transcript.trim()).filter(Boolean).join(' ');
      curAlts=[];for(const x of rs)if(x.isFinal)for(let k=1;k<x.length;k++)curAlts.push(x[k].transcript.trim());
      onLive(all());
      if(!ANDROID)timer=setTimeout(submit,quiet);
    };
    r.onerror=e=>{if(done||rec!==r)return;if(/not-allowed|service-not/.test(e.error)){done=true;clearTimeout(timer);clearTimeout(guard);failed({code:'mic_no'})}else if(e.error==='audio-capture'){done=true;failed({code:'mic_none'})}else if(e.error==='network'){done=true;failed({code:'mic_net'})}};
    r.onend=()=>{
      if(done||rec!==r)return;
      const heard=!!cur;take();clearTimeout(timer);
      if(!segs.length)return end({text:'',alts:[]});
      if(!heard||!ANDROID||!extra)return submit();
      timer=setTimeout(submit,extra);setTimeout(()=>{if(!done)try{start()}catch{submit()}},60);
    };
    clearTimeout(guard);guard=setTimeout(()=>{try{r.stop()}catch{}},45000);
    r.start();
  }
  try{start()}catch{failed({code:'mic_none'})}
  return{promise,submit,cancel:()=>end(null)};
}
Object.assign(COPY,{mic_no:'마이크가 허용되지 않았습니다. 주소창 왼쪽 아이콘에서 마이크를 허용한 뒤 다시 걸어 주세요.',mic_none:'마이크를 쓸 수 없습니다. 다른 앱이 마이크를 쓰고 있지 않은지 확인해 주세요.',mic_net:'음성 인식 서버에 연결하지 못했습니다. 인터넷을 확인해 주세요.',mic_app:'이 화면에서는 음성 인식이 되지 않습니다. 휴대폰의 Chrome에서 이 주소를 열어 주세요.'});

// ---------- 전화 통화 ----------
let call=null,lastCall=null;
const clock=ms=>{const s=Math.floor(ms/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const CALLRULE=`
THIS IS A LIVE PHONE CALL. Your reply is spoken aloud, so write only words that sound natural on the phone: contractions, short reactions ("Oh really?", "I see."), no lists, symbols, emoji or stage directions. Keep it shorter than in writing.
The learner's words come from automatic speech recognition of a Korean accent and are often misheard (r/l, f/p, v/b, th/s, dropped endings, similar-sounding words). Use the alternatives and the conversation to work out what they most likely said, and answer that. Put that sentence in "heard", keeping their real grammar mistakes. Never treat a likely mishearing as the learner's mistake. If you truly cannot tell, ask naturally, like "Sorry, did you say ...?".
Add "heard" to the JSON as its first key.`;
// 허용 창은 누른 직후에만 뜨므로 통화 버튼에서 바로 마이크를 한 번 켜 본다
const prime=()=>new Promise((ok,no)=>{
  let r;try{r=new SR();r.lang='en-US';r.onstart=()=>{ok();setTimeout(()=>{try{r.abort()}catch{}},50)};r.onerror=e=>/not-allowed|service-not/.test(e.error)?no({code:'mic_no'}):e.error==='audio-capture'?no({code:'mic_none'}):ok();r.onend=()=>ok();r.start()}catch{no({code:'mic_none'})}
});
async function startCall(){
  if(call||busy)return;chatErr='';
  if(!SR){chatErr=COPY.mic_app;draw();return}
  if(PWA&&!PWA.hasKey()){chatErr=COPY.no_key;draw();return}
  hush();const me=call={state:'dial',at:Date.now(),from:0,live:'',heard:false,quiet:0,lang:'en-US',ear:null,cut:null,wake:null,err:'',help:false,muteTts:false};
  me.day=day;me.from=chat().msgs.length;me.tick=setInterval(()=>{const e=$('#c-time');if(e)e.textContent=clock(Date.now()-me.at)},1000);
  draw();const ok=prime();awake();
  try{await ok}catch(e){endCall();chatErr=why(e);draw();return}
  runCall(me);
}
const on=me=>call===me;
const setState=(me,s)=>{if(!on(me))return;me.state=s;draw()};
async function hold(me,msg){if(!on(me))return;me.err=msg;setState(me,'hold');await new Promise(r=>me.wake=r);me.err='';me.quiet=0}
async function speakOut(me,text){
  if(!on(me))return;setState(me,'talk');me.skip=false;
  if(tts&&!me.muteTts){
    try{await tts.speak(text.slice(0,1900),{language:'en',rate:S.rate});return}
    catch(e){if(!on(me)||me.skip||e?.code==='stopped')return;me.muteTts=true;if(e?.code==='not_granted'){me.silent=true}}
  }
  if(!me.silent&&window.speechSynthesis)await device(me,{text,lang:'en'});
  else await wait(Math.min(9000,1500+text.length*55));
}
function cutIn(me){me.skip=true;me.cut?.();tts?.stop?.().catch(()=>{})}
async function runCall(me){
  let open=true;
  while(on(me)){
    const c=chat(),last=c.msgs[c.msgs.length-1];
    if(open||last?.role==='user'){
      setState(me,open?'dial':'think');
      try{const m=await converse({open,call:me});open=false;await speakOut(me,m.text);await wait(250)}
      catch(e){if(!on(me))return;await hold(me,why(e))}
      continue;
    }
    if(document.hidden){await hold(me,'화면이 꺼지거나 다른 앱으로 넘어가서 통화를 잠시 멈췄습니다.');continue}
    me.live='';me.heard=false;setState(me,'listen');
    let r;const lang=me.lang;
    me.ear=listen({lang,onLive:t=>{me.live=t;me.heard=true;const e=$('#c-live');if(e)e.textContent=t;ring()},onSound:()=>{me.heard=true;ring()}});
    try{r=await me.ear.promise}catch(e){if(!on(me))return;me.ear=null;await hold(me,why(e));continue}
    me.ear=null;if(!on(me))return;
    if(!r)continue; // 언어를 바꿨다
    me.lang='en-US';
    if(!r.text){
      if(document.hidden)continue;
      me.quiet++;
      if(me.quiet===2)await speakOut(me,S.level<2?"Are you there? It's okay. Take your time.":"Hello? Are you still there? Take your time.");
      else if(me.quiet>=5)await hold(me,'목소리가 들리지 않습니다. 휴대폰을 가까이 대고 다시 시작해 주세요.');
      continue;
    }
    me.quiet=0;const m={role:'user',text:r.text.slice(0,2000),call:true};if(r.alts.length)m.alts=r.alts;if(lang==='ko-KR')m.korean=true;
    c.msgs.push(m);saveC();
  }
}
const ring=()=>{const e=$('#c-state');if(e&&call)e.textContent=stateText(call);$('#c-ring')?.classList.toggle('hot',!!call?.heard)};
function endCall(){
  const me=call;if(!me)return;call=null;clearInterval(me.tick);me.ear?.cancel();cutIn(me);me.ctl?.abort();me.wake?.();lock?.release().catch(()=>{});
  const c=C[me.day],ms=c?c.msgs.slice(me.from):[];
  lastCall=ms.some(m=>m.role==='user')?{ms:Date.now()-me.at,msgs:ms}:null;
  draw();
}
const stateText=me=>({dial:'연결 중입니다',talk:'Claude가 말하는 중',think:'생각하는 중',hold:'잠시 멈춤',listen:me.lang==='ko-KR'?'한국어로 말하세요':me.heard?'듣고 있습니다':'말씀하세요'})[me.state];
function callView(){
  const me=call,ms=chat().msgs.slice(me.from),bot=[...ms].reverse().find(m=>m.role==='assistant'),cap=S.cap??true;
  const talk=me.state==='talk',ear=me.state==='listen';
  return h('div',{class:'roll call'},h('p',{class:'lead'},`${S.level+1}단계 ${LEVELS[S.level].n}, `,h('span',{id:'c-time'},clock(Date.now()-me.at))),
    h('button',{id:'c-ring',class:'ring '+me.state+(ear&&me.heard?' hot':''),'aria-label':talk?'끼어들어 말하기':ear?'말 끝내기':'통화 상태',onclick:()=>{if(talk)cutIn(me);else if(ear)me.ear?.submit();else if(me.state==='hold'){const w=me.wake;me.wake=null;w?.()}}},h('b',{},'Claude')),
    h('p',{class:'state',id:'c-state',role:'status'},stateText(me)),
    h('p',{class:'lead'},me.err||(talk?'동그라미를 누르면 끼어들 수 있습니다':ear?'다 말하면 잠시 뒤 저절로 답합니다. 바로 보내려면 동그라미를 누르세요':me.state==='hold'?'':' ')),
    me.state==='hold'&&h('button',{class:'main huge',onclick:()=>{const w=me.wake;me.wake=null;w?.()}},'이어서 통화'),
    h('div',{class:'cap'},cap&&bot&&h('p',{class:'en'},bot.text),cap&&bot?.ko&&(S.level<2||me.help)&&h('p',{class:'tr'},bot.ko),
      me.help&&bot?.hints?.length>0&&h('p',{class:'tr'},'이렇게 답해 보세요: ',bot.hints.join('  /  ')),
      ear&&h('p',{id:'c-live',class:'mine'},me.live)),
    h('div',{class:'trio'},h('button',{onclick:()=>{S.cap=!cap;saveS();draw()}},cap?'자막 끄기':'자막 켜기'),h('button',{'aria-pressed':String(me.help),onclick:()=>{me.help=!me.help;draw()}},me.help?'도움 끄기':'답변 도움'),
      h('button',{'aria-pressed':String(me.lang==='ko-KR'),onclick:()=>{me.lang=me.lang==='ko-KR'?'en-US':'ko-KR';if(ear)me.ear?.cancel();draw()}},me.lang==='ko-KR'?'영어로':'한국어로')),
    h('button',{id:'c-end',class:'hang',onclick:endCall},'전화 끊기'));
}
function callResult(){
  const mine=lastCall.msgs.filter(m=>m.role==='user'),fix=mine.filter(m=>m.fb?.status==='fix');
  return h('div',{class:'roll'},h('h2',{},`${clock(lastCall.ms)} 통화했습니다`),h('p',{class:'lead'},`${mine.length}번 말했고, 고칠 문장은 ${fix.length}개입니다.`),
    h('div',{class:'row',style:'margin-bottom:14px'},h('button',{class:'main',onclick:()=>{lastCall=null;tab='log';draw();summarize()}},'요점정리 만들기'),h('button',{onclick:()=>{lastCall=null;startCall()}},'다시 전화하기'),h('button',{onclick:()=>{lastCall=null;pick=false;draw();bottom()}},'전체 대화 보기')),
    fix.length>0?fix.map(m=>h('div',{class:'sheet'},h('p',{class:'old'},m.text),h('p',{class:'en no',style:'font-size:18px'},m.fb.better),m.fb.notes?.map(n=>h('p',{},n)),canSay()&&h('button',{class:'quiet',onclick:()=>say(m.fb.better)},'듣기'))):h('div',{class:'sheet'},h('p',{},'고칠 문장이 없습니다. 잘 말했어요.')));
}

// ---------- 운전 듣기 ----------
let drv=null,drvErr='',lock=null;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const idioms=()=>Object.keys(P).sort().reverse().flatMap(d=>P[d].list);
const past=()=>Object.keys(W).filter(d=>d!==day).sort().reverse().flatMap(d=>items(W[d]));
const SRC={today:['오늘 단어와 문장',()=>items(W[day])],idiom:['내 숙어',idioms],wrong:['시험에서 틀린 것',()=>Object.values(W).flatMap(items).filter(x=>x.ok===false)],past:['지난 단어 전부',past],all:['전부 섞어서',()=>[...items(W[day]),...idioms(),...past()]]};
async function makeIdioms(){
  if(working)return;working='idiom';genErr='';draw();
  const d=day;
  try{
    const s=await ai(),used=idioms().slice(0,300).map(x=>x.en);
    const v=await s.json(`Pick 10 English idioms or idiomatic phrases for a Korean adult who will learn them by listening while driving.
Level ${LEVELS[S.level].w}. At low levels choose very common short set phrases ("take a break"); at high levels choose real idioms.
They must be common in everyday or work conversation today and easy to catch by ear.
Do NOT use any of these: ${used.join(' | ')||'(none)'}.
Reply with only a JSON array of 10 objects: [{"en":"the idiom","ko":"concise Korean meaning, to be read aloud, no brackets or symbols","ex":"one short natural example sentence containing it","exKo":"Korean translation"}]`,{cache:false});
    const list=arr(v).map(x=>({en:str(x?.en),ko:str(x?.ko),ex:str(x?.ex),exKo:str(x?.exKo)})).filter(x=>x.en&&x.ko);
    if(!list.length)throw{code:'invalid_json'};
    P[d]={date:d,list:[...list,...(P[d]?.list||[])]};save('p-'+d,()=>P[d]);S.drv={...S.drv,src:'idiom'};saveS();
  }catch(e){genErr=why(e)}
  working='';draw();
}
function lines(it){
  const o=S.drv,out=[];
  for(let i=0;i<o.reps;i++)out.push({text:it.en,lang:'en',gap:900});
  if(o.ko&&it.ko)out.push({text:it.ko,lang:'ko',gap:700},{text:it.en,lang:'en',gap:900});
  if(o.ex&&it.ex)out.push({text:it.ex,lang:'en',gap:900});
  return out;
}
// 휴대폰 자체 음성으로 한 줄 읽기. 소리가 시작되지 않으면 false
const device=(me,l)=>new Promise(done=>{
  const syn=window.speechSynthesis,u=new SpeechSynthesisUtterance(l.text);let begun=false,over=false;
  const end=v=>{if(over)return;over=true;clearTimeout(t1);clearTimeout(t2);me.cut=null;done(v)};
  const t1=setTimeout(()=>{if(!begun){syn.cancel();end(false)}},6000),t2=setTimeout(()=>{syn.cancel();end(begun)},l.text.length*300+12000);
  const v=syn.getVoices().find(v=>v.lang.replace('_','-').toLowerCase().startsWith(l.lang==='ko'?'ko':'en-us'));
  u.lang=l.lang==='ko'?'ko-KR':'en-US';if(v)u.voice=v;u.rate=l.lang==='ko'?1:S.rate;
  u.onstart=()=>begun=true;u.onend=()=>end(true);u.onerror=()=>end(begun);
  me.cut=()=>{syn.cancel();end(true)};me.u=u;syn.speak(u);
});
function pickEngine(){
  const syn=window.speechSynthesis;if(!syn)return tts?'claude':null;
  const vs=syn.getVoices(),has=p=>vs.some(v=>v.lang.toLowerCase().startsWith(p));
  if(vs.length&&(!has('en')||(S.drv.ko&&!has('ko')))&&tts)return'claude';
  return'device';
}
async function playItem(me,it,q){
  const live=()=>drv===me&&me.seq===q,ls=lines(it);
  if(me.engine==='device'){
    for(const l of ls){
      if(!await device(me,l)&&live()){if(!tts)throw{code:'nosound'};me.engine='claude';break}
      if(!live())return;
      await wait(l.gap);if(!live())return;
    }
    if(me.engine==='device')return;
  }
  await tts.speak(ls.map((l,i)=>({text:l.text,language:l.lang,rate:l.lang==='ko'?1:S.rate,gapBeforeMs:i?ls[i-1].gap:0})));
}
async function drive(me){
  while(drv===me){
    if(me.paused){await new Promise(r=>me.wake=r);continue}
    const q=me.seq;drawDrive();
    try{await playItem(me,me.list[me.i],q)}
    catch(e){
      if(drv!==me)return;
      if(me.seq!==q)continue;
      if(document.hidden||e?.reason==='hidden'||e?.reason==='interrupted'||e?.code==='busy'){me.paused=true;drawDrive();continue}
      drvErr=e?.code==='rate_limited'?'Claude 음성의 시간당 한도를 다 썼습니다. 잠시 뒤에 다시 시작해 주세요.':e?.code==='not_granted'?'이 페이지의 읽어주기가 꺼져 있습니다.':e?.code==='stopped'?'':'소리를 내지 못했습니다. 휴대폰 설정에서 텍스트 음성 변환에 영어와 한국어가 있는지 확인해 주세요.';
      stopDrive();return;
    }
    if(drv!==me)return;
    if(me.seq===q){move(me,1);await wait(me.engine==='claude'?900:500)}
  }
}
const mixUp=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
function move(me,n){me.i+=n;if(me.i>=me.list.length){me.i=0;me.round++;if(S.drv.mix)mixUp(me.list)}if(me.i<0)me.i=me.list.length-1}
function cutNow(me){me.seq++;const c=me.cut;c?.();if(me.engine==='claude')tts?.stop().catch(()=>{});me.wake?.();me.wake=null}
async function awake(){try{lock=await navigator.wakeLock.request('screen');lock.addEventListener('release',()=>{lock=null;drawDrive()});if(!drv&&!call)lock.release();drawDrive()}catch{lock=null}}
function startDrive(){
  const list=[...SRC[S.drv.src][1]()];if(!list.length)return;
  hush();drvErr='';if(S.drv.mix||S.drv.src==='all')mixUp(list);
  const engine=pickEngine();if(!engine){drvErr='이 브라우저에서는 소리를 낼 수 없습니다. Chrome에서 열어 주세요.';draw();return}
  drv={list,i:0,round:1,seq:0,paused:false,engine,cut:null,wake:null};draw();awake();drive(drv);
}
function stopDrive(){const me=drv;if(!me)return;drv=null;cutNow(me);lock?.release().catch(()=>{});draw()}
const drawDrive=()=>{if(tab==='drive'&&drv)draw()};
function driveView(){
  const o=S.drv,set=v=>{S.drv={...S.drv,...v};saveS();draw()};
  if(drv){
    const me=drv,it=me.list[me.i];
    return h('div',{class:'roll player'},h('p',{class:'lead'},`${me.i+1} / ${me.list.length}, ${me.round}바퀴째${me.paused?', 잠시 멈춤':''}`),
      h('div',{class:'now'},h('p',{class:'en big'},it.en),h('p',{class:'bigko'},it.ko)),
      h('button',{id:'d-pause',class:'main huge',onclick:()=>{me.paused=!me.paused;cutNow(me);draw()}},me.paused?'이어서 듣기':'잠시 멈춤'),
      h('div',{class:'pair'},h('button',{id:'d-prev',onclick:()=>{move(me,-1);cutNow(me);draw()}},'이전'),h('button',{id:'d-next',onclick:()=>{move(me,1);cutNow(me);draw()}},'다음')),
      h('button',{id:'d-stop',onclick:stopDrive},'끝내기'),
      h('p',{class:'lead'},lock?'듣는 동안 화면이 꺼지지 않게 유지합니다.':'화면이 꺼지면 소리도 멈출 수 있습니다. 휴대폰의 화면 자동 꺼짐 시간을 길게 해 두세요.'));
  }
  const n=SRC[o.src][1]().length,sw=(k,t)=>h('label',{class:'sw'},h('input',{type:'checkbox',id:'o-'+k,checked:o[k],onchange:e=>set({[k]:e.target.checked})}),t),my=idioms();
  return h('div',{class:'roll'},h('h2',{},'운전하며 반복 듣기'),h('p',{class:'lead'},'출발하기 전에 시작해 두세요. 끝내기를 누를 때까지 처음부터 계속 반복합니다.'),
    h('div',{class:'sheet'},h('h3',{},'무엇을 들을까요'),h('div',{class:'topics'},Object.entries(SRC).map(([k,[t,f]])=>h('button',{'aria-pressed':String(o.src===k),onclick:()=>set({src:k})},`${t} ${f().length}`))),
      h('h3',{},'영어를 몇 번씩'),h('div',{class:'topics'},[1,2,3].map(x=>h('button',{'aria-pressed':String(o.reps===x),onclick:()=>set({reps:x})},`${x}번`))),
      h('div',{style:'margin-top:8px'},sw('ko','한국어 뜻도 읽기'),sw('ex','영어 예문도 읽기'),sw('mix','순서 섞기')),
      h('button',{class:'main huge',disabled:!n,onclick:startDrive},n?'듣기 시작':'들을 내용이 없습니다'),
      !n&&h('p',{class:'mute'},o.src==='today'?'암기 화면에서 오늘의 단어를 먼저 받으세요.':o.src==='idiom'?'아래에서 숙어를 먼저 받으세요.':'다른 항목을 골라 주세요.'),drvErr&&h('p',{class:'no',role:'alert'},drvErr)),
    h('div',{class:'sheet'},h('h3',{},`내 숙어 ${my.length}개`),h('p',{},`${S.level+1}단계 ${LEVELS[S.level].n}에 맞는 숙어를 받아 모읍니다.`),
      h('button',{class:'main',disabled:!!working,onclick:makeIdioms},working==='idiom'?'고르는 중입니다…':'새 숙어 10개 받기'),genErr&&h('p',{class:'no',role:'alert'},genErr),PWA?.starter&&!my.length&&h('button',{class:'plain',style:'margin-top:8px',onclick:()=>{P[day]={date:day,list:PWA.starter(S.level)};save('p-'+day,()=>P[day]);S.drv={...S.drv,src:'idiom'};saveS();draw()}},'기본 숙어로 바로 듣기'),
      my.length>0&&h('details',{style:'margin-top:12px'},h('summary',{},'목록 보기'),h('ul',{class:'words'},my.slice(0,300).map(x=>h('li',{},h('b',{class:'en'},x.en),h('span',{},x.ko)))))));
}

// ---------- 요점정리 ----------
async function summarize(){
  if(working)return;working='sum';sumErr='';draw();
  const d=day,ms=chat().msgs,n=ms.length;
  try{
    const s=await ai();
    const talk=ms.map(m=>(m.role==='user'?'LEARNER: ':'CLAUDE: ')+m.text+(m.fb?.status==='fix'?`\n  (corrected: ${m.fb.better})`:'')).join('\n').slice(-60000);
    const v=await s.json(`Below is today's English practice conversation between a Korean learner (level: ${LEVELS[S.level].n}) and Claude. Write a review sheet in Korean the learner can reread in two minutes. Use only what is in the conversation; leave a list empty rather than inventing.
Reply with only JSON:
{"title":"short Korean title of what was discussed","points":["2-4 key points of the conversation, Korean"],"expressions":[{"en":"useful expression from the conversation","ko":"Korean meaning"}],"fixes":[{"before":"what the learner said","after":"corrected","why":"short Korean reason"}],"next":"one concrete thing to practise next time, Korean"}
At most 5 expressions and 5 fixes, most important first.

CONVERSATION
${talk}`,{cache:false});
    const r={date:d,count:n,title:str(v?.title),points:arr(v?.points).map(str).filter(Boolean),expressions:arr(v?.expressions).map(x=>({en:str(x?.en),ko:str(x?.ko)})).filter(x=>x.en),fixes:arr(v?.fixes).map(x=>({before:str(x?.before),after:str(x?.after),why:str(x?.why)})).filter(x=>x.after),next:str(v?.next)};
    if(!r.title||!r.points.length)throw{code:'invalid_json'};
    R[d]=r;save('s-'+d,()=>R[d]);
  }catch(e){sumErr=why(e)}
  working='';draw();
}
const sheet=r=>[h('h2',{},r.title),h('ul',{style:'padding-inline-start:20px;margin:6px 0'},r.points.map(p=>h('li',{},p))),
  r.expressions.length>0&&[h('h3',{},'건진 표현'),h('ul',{class:'words'},r.expressions.map(x=>h('li',{},h('b',{class:'en'},x.en),h('span',{},x.ko))))],
  r.fixes.length>0&&[h('h3',{},'고친 문장'),r.fixes.map(x=>h('div',{style:'margin-bottom:10px'},h('div',{class:'old'},x.before),h('div',{class:'en no'},x.after),h('div',{class:'mute'},x.why)))],
  r.next&&[h('h3',{},'다음에 연습할 것'),h('p',{},r.next)]];
function logView(){
  const r=R[day],ms=C[day]?.msgs||[],mine=ms.filter(m=>m.role==='user').length;
  const days=[...new Set([...Object.keys(W),...Object.keys(C).filter(d=>C[d].msgs.length),...Object.keys(R)])].filter(d=>d!==day).sort().reverse();
  const make=t=>h('button',{class:'main',disabled:!!working,onclick:summarize},working==='sum'?'정리하는 중입니다…':t);
  return h('div',{class:'roll'},h('h2',{},'오늘의 요점정리'),
    h('div',{class:'sheet'},r?[sheet(r),r.count<ms.length&&h('div',{style:'margin-top:12px'},h('p',{class:'mute'},'정리한 뒤에 대화를 더 했습니다.'),make('다시 정리하기'))]:
      mine?[h('p',{},`오늘 ${mine}번 말했습니다. 대화를 마쳤으면 요점을 정리하세요.`),make('오늘 대화 정리하기')]:[h('p',{},'오늘 대화가 아직 없습니다. 대화를 하고 나면 요점, 표현, 고친 문장을 여기에 정리합니다.'),h('button',{class:'main',onclick:()=>{tab='chat';draw()}},'대화하러 가기')],
      sumErr&&h('p',{class:'no',role:'alert'},sumErr)),
    h('h2',{},'지난 기록'),days.length?h('div',{class:'sheet'},days.slice(0,120).map(d=>{
      const x=h('details',{ontoggle:()=>{if(x.open&&x.children.length<2)x.append(h('div',{style:'padding-bottom:14px'},R[d]&&sheet(R[d]),W[d]&&[h('h3',{},'외운 단어와 문장'),h('ul',{class:'words'},items(W[d]).map(w=>h('li',{},h('b',{class:'en'},w.en),h('span',{},w.ko))))],C[d]?.msgs.length>0&&[h('h3',{},'대화 전체'),h('p',{class:'log'},C[d].msgs.map(m=>(m.role==='user'?'나: ':'Claude: ')+m.text).join('\n\n'))]))}},h('summary',{},nice(d),R[d]?` · ${R[d].title}`:''));return x})):h('p',{class:'lead'},'내일부터 지난 기록이 날짜별로 쌓입니다.'));
}

// ---------- 기록 옮기기 ----------
function merge(o){
  const isD=d=>/^\d{4}-\d\d-\d\d$/.test(d);let n=0;
  const word=x=>({en:str(x?.en),ko:str(x?.ko),ipa:str(x?.ipa),pos:str(x?.pos),ex:str(x?.ex),exKo:str(x?.exKo),...(typeof x?.ok==='boolean'?{ok:x.ok}:{}),...(x?.known?{known:true}:{}),...(isD(x?.last)?{last:x.last}:{})});
  for(const[d,v]of Object.entries(o.W||{}))if(isD(d)&&!W[d]&&arr(v?.words).length&&str(v?.sentence?.en)){W[d]={date:d,level:v.level|0,words:v.words.map(word).filter(x=>x.en),sentence:{...word(v.sentence),tip:str(v.sentence.tip),full:true}};saveW(d);n+=W[d].words.length+1}
  const have=new Set(idioms().map(x=>x.en.toLowerCase()));
  for(const[d,v]of Object.entries(o.P||{}))if(isD(d)){const add=arr(v?.list).map(word).filter(x=>x.en&&x.ko&&!have.has(x.en.toLowerCase()));if(add.length){add.forEach(x=>have.add(x.en.toLowerCase()));P[d]={date:d,list:[...(P[d]?.list||[]),...add]};save('p-'+d,()=>P[d]);n+=add.length}}
  for(const[d,v]of Object.entries(o.R||{}))if(isD(d)&&!R[d]&&str(v?.title)){R[d]={date:d,count:v.count|0,title:str(v.title),points:arr(v.points).map(str),expressions:arr(v.expressions).map(x=>({en:str(x?.en),ko:str(x?.ko)})),fixes:arr(v.fixes).map(x=>({before:str(x?.before),after:str(x?.after),why:str(x?.why)})),next:str(v.next)};save('s-'+d,()=>R[d]);n++}
  return n;
}
function transfer(){
  const msg=h('p',{class:'mute',role:'status'}),box=h('textarea',{id:'imp',rows:2,'aria-label':'옮길 기록','placeholder':'복사한 기록을 여기에 붙여 넣으세요'});
  return h('details',{style:'margin-top:14px'},h('summary',{},'단어·숙어 기록 옮기기'),h('p',{class:'mute'},'단어, 숙어, 요점정리만 옮깁니다. 대화 전문은 빠집니다.'),
    h('div',{class:'row'},h('button',{class:'main',onclick:async()=>{const t='HARU1'+JSON.stringify({W,P,R});try{await navigator.clipboard.writeText(t);msg.textContent='복사했습니다. 다른 쪽 앱의 설정에서 붙여 넣으세요.'}catch{box.value=t;box.select();msg.textContent='아래 글자를 길게 눌러 전체 복사해 주세요.'}}},'기록 복사하기')),
    h('div',{style:'margin:10px 0'},box),h('button',{class:'main',onclick:()=>{try{const t=box.value.trim();if(!t.startsWith('HARU1'))throw 0;const n=merge(JSON.parse(t.slice(5)));box.value='';msg.textContent=n?`새 항목 ${n}개를 가져왔습니다.`:'새로 가져올 항목이 없습니다.';draw()}catch{msg.textContent='복사한 기록이 아닙니다. 처음부터 끝까지 다시 복사해 주세요.'}}},'가져오기'),msg);
}

// ---------- 공통 ----------
function openSet(){
  const d=$('#dlg');
  const fill=()=>d.replaceChildren(h('h2',{style:'margin-top:0'},'설정'),h('h3',{},'대화 단계'),h('div',{class:'levels'},LEVELS.map((l,i)=>h('button',{type:'button','aria-pressed':String(S.level===i),onclick:()=>{S.level=i;saveS();fill();draw()}},h('b',{},`${i+1}단계 ${l.n}`),h('span',{},l.d)))),
    h('p',{class:'mute'},'대화는 다음 답변부터, 단어는 다음에 받을 때부터 바뀐 단계로 나옵니다.'),
    h('label',{for:'pause',class:'mute'},'통화할 때 내 말이 끝나길 기다리는 시간'),h('select',{id:'pause',onchange:e=>{S.pause=+e.target.value;saveS()}},PAUSE.map(([t],i)=>h('option',{value:i,selected:pauseSet()===i},t))),
    h('label',{for:'rate',class:'mute'},'읽는 속도'),h('select',{id:'rate',onchange:e=>{S.rate=+e.target.value;saveS()}},[[.75,'천천히'],[.9,'조금 천천히'],[1,'보통'],[1.2,'빠르게']].map(([v,t])=>h('option',{value:v,selected:S.rate===v},t))),
    h('label',{class:'sw'},h('input',{type:'checkbox',id:'auto',checked:S.speak,onchange:e=>{S.speak=e.target.checked;saveS();draw()}}),'Claude의 말을 자동으로 읽어 주기'),
    PWA?.settings?.(h,()=>{fill();draw()}),transfer(),
    h('button',{class:'main',style:'margin-top:16px',onclick:()=>d.close()},'닫기'));
  if(!ready)return;fill();if(!d.open)d.showModal();
}
function streak(){
  const on=d=>(C[d]?.msgs.some(m=>m.role==='user'))||items(W[d]).some(x=>x.known||x.last===d);
  const t=dt(day);let n=0;if(on(day))n++;for(;;){t.setDate(t.getDate()-1);if(!on(today(t)))break;n++}return n;
}
function draw(){
  const old=$('#deck')?.scrollLeft,ty=$('#talk')?.scrollTop,focus=document.activeElement?.id;
  const body=loadErr?h('div',{class:'roll'},h('h2',{},loadErr),h('button',{class:'main',onclick:load},'다시 불러오기')):!ready?h('div',{class:'roll'},h('h2',{},'기록을 불러오는 중입니다')):{memo,chat:chatView,drive:driveView,log:logView}[tab]();
  $('#app').replaceChildren(h('section',{},ready&&!col&&h('p',{class:'note'},PWA?'이 브라우저에서는 기록을 저장할 수 없습니다.':'지금은 저장이 되지 않습니다. claude.ai에 로그인해서 열면 기록이 남습니다.'),saveFail&&h('p',{class:'note',role:'alert'},'저장하지 못했습니다. 인터넷 연결을 확인해 주세요. 다음 저장 때 다시 시도합니다.'),body));
  document.querySelectorAll('nav button').forEach(b=>b.dataset.tab===tab?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  const n=ready?streak():0;$('#streak').textContent=n?`${n}일째 이어가는 중`:'';
  if(old&&$('#deck')){$('#deck').style.scrollBehavior='auto';$('#deck').scrollLeft=old;$('#deck').style.scrollBehavior=''}
  document.body.classList.toggle('calling',!!call);
  if($('#talk')){if(ty!=null)$('#talk').scrollTop=ty;else bottom()}
  if(focus==='draft'||/^[doc]-/.test(focus))document.getElementById(focus)?.focus();if($('#draft'))grow($('#draft'));
}
document.querySelectorAll('nav button').forEach(b=>b.addEventListener('click',()=>{if(mic.on)micStop();lastCall=null;if(b.dataset.tab!=='drive')stopDrive();tab=b.dataset.tab;genErr='';draw();if(tab==='chat')bottom()}));
$('#open-set').addEventListener('click',openSet);
document.addEventListener('visibilitychange',()=>{
  if(call){if(!document.hidden&&!lock)awake();return}
  if(!document.hidden&&drv){if(!lock)awake();return}
  if(document.hidden||!ready||busy||working||quiz)return;
  if(today()!==day){day=today();shown.clear();pick=false;chatErr='';genErr='';sumErr=''}
  if(col&&!Object.values(chain).some(q=>q.run)&&!saveFail)load();else draw();
});
const hot=window.claude?.hot;
hot?.snapshot?.(()=>({tab,draft,topic}));
const boot=d=>{if(d?.tab){tab=d.tab;draft=d.draft||'';topic=d.topic||topic}draw();load();
  window.claude?.use?.('tts').then(x=>{if(x){tts=x;if(ready)draw()}},()=>{});
  window.claude?.use?.('dictation').then(x=>{if(x){wireMic(x);if(ready)draw()}},()=>{})};
hot?.ready?hot.ready(boot):boot(hot?.data);
}
