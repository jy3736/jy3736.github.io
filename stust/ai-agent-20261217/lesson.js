const $=id=>document.getElementById(id);
const decks = {
  first:{label:'12/17', slides:[]},
  second:{label:'12/24', slides:[]},
  extra:{label:'延伸', slides:[]}
};
function register(key,item) {
  return decks[key].slides.push(item)-1;
}
function picture(src,title,key='first'){
 const i=register(key,{src,title});
 return '<button class="pic" data-session="'+key+'" data-slide="'+i+'"><img loading="lazy" src="'+src+'" alt="'+title+'">'+title+'　⛶</button>';
}
function overview(key,day){
 const name=key==='first'?'AI 怎麼學、怎麼答':'問答 AI 小工具實作';
 $(key+'-cover').innerHTML=picture('slides/'+day+'/start.webp',decks[key].label+'　'+name,key);
}
function teachingSlide(key,target,heading,rows,task){
 const item=document.createElement('article');
 item.className='guide';
 item.innerHTML='<small>智慧雨林學生專題工作坊　／　'+decks[key].label+'</small><h4>'+heading+'</h4><dl>'+
 rows.map(([term,body])=>'<dt>'+term+'</dt><dd>'+body+'</dd>').join('')+'</dl><p>'+task+'</p>';
 const button=document.createElement('button');
 button.className='project-step';
 button.dataset.session=key;
 button.dataset.slide=register(key,{guide:item,title:heading});
 button.textContent='放映這一步　⛶';
 button.setAttribute('aria-label','放映：'+heading);
 target.append(button);
}
overview('first','1217');
const stops=[
['00 – 18','機器學習｜球會落在哪裡？','arkanoid-ml',
'機器學習（ML）從例子找規律。先用滑鼠移動球拍，按空白鍵發球，試接三球。手動模式記錄你把球拍放在哪裡，AI 自學則用真正的落點修正預測。','切到「AI 學習」，按「開始學習」，調到 16 倍速。比較前後兩段各 20 球的誤差中位數。AI 能快速反覆練習，這次有變準嗎？加速和學得準要分開看。',
[[1,'從範例預測新情況'],[6,'從球況推算球拍位置'],[7,'兩種模式的答案來源'],[10,'比較上場表現']],[['manual','先自己接球'],['learn','看 AI 學習']]],
['18 – 30','生成式 AI｜說得順，就可信嗎？','genai-agent',
'聊天機器人（Chatbot）讓你用對話交代需求。生成式 AI 會根據前文，一步一步產生接下來的文字。它可以寫得很像真的，即使你沒有給它資料。','打開逐詞生成，觀察候選詞和機率。再想想，若只問「明天下午安平幾點滿潮」，還需要哪一天、哪個地點、哪份預報才能相信答案？',
[[1,'逐步生成文字'],[2,'拆解步驟與核對結果']],[['generate','試試逐詞生成']]],
['30 – 43','AI Agent｜讓它動手，你來驗收','genai-agent',
'AI 代理人（Agent）能依目標選工具、執行、查看結果，再決定下一步。請它「說明怎麼下載」和「下載後列出前三筆」需要的證據不同。','在模擬器追蹤一次工具操作，找出它何時讀資料、何時需要你確認。換成潮汐任務，你會開哪個檔案來核對？這段模擬不會動到你的電腦。',
[[3,'Agent 的工作迴圈'],[4,'依成果選合作方式'],[5,'交辦與驗收']],[['agent','打開 Agent 模擬器']]],
['43 – 55','RAG｜先找到證據，再回答','rag',
'檢索增強生成（RAG）把查到的資料交給生成式 AI。先依問題找相關片段（R），把片段、問題與回答規則放在一起（A），再產生附出處的答案（G）。','打開長照示範，選「怎麼申請長照服務？可以打 1966 嗎？」追到引用片段，圈出支持答案的原句。如果片段沒寫某個中心今天還有幾個名額，回答應該怎麼說？',
[[1,'檢索、組合與生成'],[4,'跟著一題走完 RAG']],[['simulation','操作 RAG 示範']]]];
for(const [time,title,dir,intro,task,slides,links] of stops){
 const s=document.createElement('article');s.className='station';
 const pics=slides.map(([n,t])=>picture('slides/1217/'+dir+'-'+n+'.webp',t));
 s.innerHTML='<div><small>'+time+' 分鐘</small><h3>'+title+'</h3><p>'+intro+'</p><p><b>換你試試　</b>'+task+'</p><div class="actions">'+links.map(([hash,t])=>'<a class="btn" target="_blank" href="lessons/'+dir+'/index.html#'+hash+'">'+t+' ↗</a>').join('')+'<a class="line" target="_blank" href="lessons/'+dir+'/index.html#handout">完整講義 ↗</a></div></div><div><div class="preview"></div><div class="thumbs"></div></div>';
 const select=i=>{s.querySelector('.preview').innerHTML=pics[i];s.querySelectorAll('.thumbs button').forEach((b,k)=>{b.classList.toggle('on',k===i);b.setAttribute('aria-pressed',k===i)})};
 slides.forEach(([,t],i)=>{const b=document.createElement('button');b.textContent=i+1;b.title=t;b.onclick=()=>select(i);s.querySelector('.thumbs').append(b)});
 select(0);$('stations').append(s);
}
teachingSlide('first',$('skill-slide'),'編寫 AI 技能：留下檢查方法',[
 ['讀檔','列出來源、日期、欄位和單位。'],
 ['抽查','選一筆原始紀錄，說明畫面應該顯示什麼。'],
 ['試缺值','原始欄位留空時，顯示缺值，不要填成零。']
],'請加入自己的規則，存成「資料檢查.md」。');
// Reuse the reading text in projection mode, in the same order.
for (const guide of document.querySelectorAll('#project-guide .guide')) {
 const button=document.createElement('button');
 button.dataset.session='first';
 button.dataset.slide=register('first',{guide:guide.cloneNode(true),title:guide.querySelector('h4').textContent});
 button.textContent='放映這一張　⛶';
 button.setAttribute('aria-label','放映：'+guide.querySelector('h4').textContent);
 guide.append(button);
}
$('lab-map').innerHTML=picture('slides/1217/lab.webp','三輪對話：找資料、做第一版、試用再改版');
$('lab-gallery').innerHTML=[
 ['compare','06:00｜哪個數字是實測？'],
 ['low','08:29｜為什麼實測欄是空的？'],
 ['gap','缺值｜沒有量到，曲線怎麼畫？'],
 ['odd','異常｜保留原值，提醒使用者'],
 ['theme2','改版驗收｜換了主題，讀值變了嗎？']
].map(([file,title])=>picture('slides/1217/'+file+'.webp',title)).join('');
teachingSlide('first',$('prepare').querySelector('h2'),'帶一句你聽過的 AI 說法來查證',[
 ['說法','只要 AI 回答附上連結，內容就一定正確嗎？'],
 ['資料','找出發布單位與原文。也可以用講義的資料包。'],
 ['再問','這份文件沒有告訴你什麼？']
],'12/24 用查證過的資料替「AI 熟不熟」出題。');
function dayTwoFigures(target,items){
 const row=document.createElement('div');
 row.className='frames day-two-figures';
 row.innerHTML=items.map(([id,title])=>picture('slides/1224/ai-'+id+'.webp',title,'second')).join('');
 target.before(row);
}
overview('second','1224');
const steps=document.querySelectorAll('#week2 > h3');
teachingSlide('second',steps[0],'AI 說得很肯定，就查過資料了嗎？',[
 ['先判斷','選是、否或還不確定。'],
 ['說理由','找出這句話最需要查證的詞。'],
 ['換個說法','把「一定」換成「可能」，答案會改變嗎？']
],'先寫自己的判斷，再開 AI 對話。');
dayTwoFigures(steps[1],[["03", "AI 的知識從哪裡來？"]]);
teachingSlide('second',steps[1],'文件放在哪裡？誰訂的？',[
 ['看標題','D20 是南臺科大轉知的資安宣導。'],
 ['看原文','行政院訂定指引，對象是行政院及所屬機關（構）。'],
 ['問範圍','能據此判斷某門課允許 AI 代寫嗎？']
],'把網站、制定者和適用對象分開記錄。');
dayTwoFigures(steps[2],[["05", "南臺網站上的文件，就是南臺訂的嗎？"]]);
teachingSlide('second',steps[2],'讓查詢網頁找回證據',[
 ['索引','只讀 sources 的 20 張資料卡。'],
 ['查找','輸入「引文」，看看哪張卡談到虛構引用。'],
 ['檢查','對照文件代號、段落與原始連結。']
],'claims.csv 裡有故意寫錯的句子，不能當證據。');
dayTwoFigures($('rag-tool'),[["06", "從一堆文件到可以搜尋的知識庫"], ["09", "我們要做的問答工具長什麼樣子？"]]);
teachingSlide('second',steps[3],'RAG｜把問題和證據交給 AI',[
 ['檢索','找出能判斷這句話的段落。'],
 ['生成','請 AI 說明是、否或資料不足，附上依據。'],
 ['追問','哪一句支持判斷？換個情境還成立嗎？']
],'人要打開原文，確認模型沒有擴大解釋。');
dayTwoFigures($('claim-solution'),[["10", "直接問 AI，和帶著資料問 AI，有什麼不同？"], ["11", "RAG 到底是怎麼運作的？"]]);
dayTwoFigures(steps[4],[["13", "是、否，還是資料不足？"]]);
teachingSlide('second',steps[4],'從一張資料卡出兩題',[
 ['正確題','保留適用條件，用自己的話重述。'],
 ['錯誤題','只改一個關鍵條件，讓同學指出錯在哪裡。'],
 ['退回題','文件沒提到，不能就此判成錯誤。']
],'兩人交換審題，確認能用原文判斷。');
dayTwoFigures($('review-slide'),[["14", "如何從一段文件產生兩道是非題？"], ["16", "從 20 張資料卡到 100 道是非題"]]);
teachingSlide('second',$('review-slide'),'AI 熟不熟？你會怎麼做？',[
 ['引文查證','AI 給的句子有引號，就能當成作者原話嗎？'],
 ['個資保護','示範整理表格時，可以用虛構名單嗎？'],
 ['使用範圍','老師允許 AI 潤稿，也代表能請它代寫全文嗎？']
],'自主練習或多人 PK 後，請查原文，說明負責任的做法。');
teachingSlide('second',steps[5],'讓同學試玩「AI 熟不熟」本機版',[
 ['準備題庫','用 RAG 生成兩題，核對原文後存成 CSV。'],
 ['動手做','請 AI Agent 做單檔網頁，讀入題庫。作答後才顯示解析與出處。'],
 ['交換試玩','答對加一分，每題只算一次。一對一錯應得一分。']
],'時間夠就挑戰線上 PK，回家也能沿用題庫，邀同學連線搶答。');
dayTwoFigures($('survey'),[["17", "從 RAG 知識庫到「AI 熟不熟」網路 PK"]]);
function pair(id,dir,list){
 $(id).innerHTML=list.map(([file,title])=>picture('lessons/'+dir+'/figures/'+dir+'/'+file,title,'extra')).join('');
}
pair('tidePics','08-anping-tides',[['drag.svg','時間移動，哪些數字要跟著變？'],['gap.svg','沒查到時，畫面怎麼說？']]);
$('arenaPics').innerHTML=[['modes.webp','示範｜玩家選單、常識導覽、單人練習、加入 PK'],['pk-phones.webp','多人 PK｜出題、搶先答對 +1、答錯 −1'],['host-ranking.webp','主持人控制台｜公布答案與即時排名']].map(([f,t])=>picture('figures/ai-true-false/'+f,t,'extra')).join('');
pair('protoPics','01-whack-a-mole',[['presentation-prototype.webp','表達呈現型原型｜看得到什麼？'],['interaction-prototype.webp','互動模擬型原型｜點下去之後呢？']]);
$('extras').className='readings';
for(const [id,t,desc,file,guide] of [['01-dashboard','照護待辦追蹤看板','先載入「待辦.csv」，未完成 2 件，未指派 1 件。換成「改派測試.csv」，未完成仍是 2 件，未指派應變成 0 件。','dashboard','帶做-01-dashboard'],['02-handover','跨班交接與回覆追蹤','讀「白班.csv」，再翻後續卡 B。把 E001 約定改到 18:00，保留原約定 17:00。確認同一位住民的 E007 沒被改到。','handover','帶做-02-handover']]){
 $('extras').insertAdjacentHTML('beforeend','<article><h3>'+t+'</h3><p>'+desc+'</p><div class="actions"><a target="_blank" href="lessons/智慧照護實作-'+id+'/index.html">原型教案 ↗</a><a target="_blank" href="lessons/課堂帶做-'+id+'/index.html">逐步帶做 ↗</a><a download href="lessons/課堂帶做-'+id+'/'+file+'-data.zip">練習資料 ↓</a>'+(guide?'<a target="_blank" href="lessons/'+guide+'/index.html">帶做（附參考成果） ↗</a>':'')+'</div></article>');
}
let pos=0,session='first';
const screenBox=$('screen');
function show(i,key=session){
 session=key;
 const deck=decks[key].slides;
 screenBox.setAttribute('aria-label',decks[key].label+' 簡報');
 pos=Math.min(deck.length-1,Math.max(i,0));
 const {guide,src,title}=deck[pos];
 $('large').hidden=Boolean(guide);
 $('guide-slide').hidden=!guide;
 if(guide) $('guide-slide').replaceChildren(guide);
 else { $('large').src=src; $('large').alt=title; }
 $('counter').textContent=decks[key].label+'　'+(pos+1)+' / '+deck.length;
 $('prev').disabled=!pos;$('next').disabled=pos===deck.length-1;
 if(!screenBox.open){screenBox.showModal();document.documentElement.requestFullscreen?.().catch(()=>{})}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-slide],[data-play]');
 if(!b)return;
 if(b.dataset.play)show(Number(b.dataset.start||0),b.dataset.play);
 else show(Number(b.dataset.slide),b.dataset.session);
});
$('prev').onclick=()=>show(pos-1);$('next').onclick=()=>show(pos+1);$('close').onclick=()=>screenBox.close();
screenBox.onclose=()=>{if(document.fullscreenElement)document.exitFullscreen()};
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&screenBox.open)screenBox.close()});
screenBox.onkeydown=e=>{if(e.key==='ArrowLeft')show(pos-1);if(e.key==='ArrowRight')show(pos+1)};
for(const pre of document.querySelectorAll('pre')){
 const b=document.createElement('button');b.className='copy';b.textContent='複製內容';pre.after(b);
 b.onclick=async()=>{try{await navigator.clipboard.writeText(pre.textContent);b.textContent='已複製'}catch{const r=document.createRange();r.selectNodeContents(pre);getSelection().removeAllRanges();getSelection().addRange(r);b.textContent='已選取，請手動複製'}setTimeout(()=>b.textContent='複製內容',2400)};
}
for(let h=0;h<24;h++)$('hour').add(new Option(String(h).padStart(2,'0')+':00',h));
$('hour').value='10';
let change=0;
async function lookup(){
 const token=++change,d=$('day').value,h=+$('hour').value,path='api/'+d+'.json';
 $('endpoint').href=path;
 const previous=new Date(Date.parse(d+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 let day=samples[d],yesterday=samples[previous],fallback=false;
 if(location.protocol!=='file:'){
  try{const response=await fetch(path);if(!response.ok)throw Error();day=await response.json();
   if(!h && yesterday){const response=await fetch('api/'+previous+'.json');if(!response.ok)throw Error();yesterday=await response.json()}}catch{fallback=true}
 }
 if(token!==change)return;
 const hour=r=>Number(r.time.slice(11,13)),obs=n=>day.observations.find(r=>hour(r)===n&&Number.isFinite(r.heightM));
 const now=obs(h),prior=h?obs(h-1):yesterday?.observations.find(r=>hour(r)===23&&Number.isFinite(r.heightM)),next=day.tides.find(r=>r.event==='滿潮'&&hour(r)>=h);
 const cm=r=>Math.round(r.heightM*100),diff=now&&prior?cm(now)-cm(prior):null;
 const text=diff===null?'缺少相鄰兩筆實測，無法判斷一小時內的變化。':diff===0?'與前一小時相同。':'比前一小時的 '+cm(prior)+' cm '+(diff>0?'升高':'降低')+' '+Math.abs(diff)+' cm。';
 $('results').innerHTML='<div>安平商港 · 整點實測<b>'+(now?cm(now)+' cm':'無實測資料')+'</b></div><div>安平區 · 當日下一次滿潮預報<b>'+(next?next.time.slice(11,16)+'　'+next.heightCm+' cm':'當日無後續滿潮預報')+'</b></div><p>'+text+(fallback?' 讀取失敗，改用內附樣本。<button id="retry">重試</button>':'')+'</p>';
 if(fallback)$('retry').onclick=lookup;
 const cite=r=>r?r.provider+' '+r.location+' '+r.time+' '+(r.heightM??r.heightCm)+' '+r.unit+'（'+r.file+' records['+r.index+']）':'樣本缺資料';
 $('evidence').textContent='請只依以下資料回答，逐句註明檔名和索引。缺資料就說明，不推測。\n'+d+' 臺灣時間 '+h+':00，安平商港潮高比前一小時高嗎？安平區當日接下來何時滿潮？\n本時實測：'+cite(now)+'\n前一小時：'+cite(prior)+'\n滿潮預報：'+cite(next);
}
$('day').onchange=$('hour').onchange=lookup;lookup();
let bag,score,timer,locked;
function action(label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=fn;$('answers').append(b)}
function start(){score=0;bag=[...questions];ask()}
function ask(){
 const q=bag.splice(Math.floor(Math.random()*bag.length),1)[0];locked=false;
 let end=Date.now()+15000;
 $('question').textContent='#'+q.題號+'　'+q.題目;$('feedback').textContent='';$('answers').replaceChildren();
 function status(t){$('status').textContent='第 '+(questions.length-bag.length)+' / '+questions.length+' 題　累計 '+score+' 分　'+t}
 function judge(a){
  if(locked)return;locked=true;clearInterval(timer);if(Date.now()>=end)a='';
  const ok=a===q.答案;score+=ok?1:-1;status(ok?'答對 +1':a?'答錯 −1':'逾時 −1');
  $('feedback').textContent='答案是「'+q.答案+'」。'+q.解析;const link=document.createElement('a');link.href=q.網址;link.textContent=q.文件+' · '+q.來源+' · '+q.位置+' ↗';link.target='_blank';link.rel='noopener';$('feedback').append(document.createElement('br'),link);$('answers').replaceChildren();action(bag.length?'下一題':'再玩一次',bag.length?ask:start)
 }
 for(const a of ['是','否'])action(a,()=>judge(a));
 const tick=()=>{const left=Math.ceil((end-Date.now())/1000);if(left<=0)judge('');else status('剩 '+left+' 秒')};
 timer=setInterval(tick,250);tick();
}
action('開始試玩',start);
const links=[...document.querySelectorAll('nav a[href^="#"]')];
function highlight(){const current=links.filter(a=>document.querySelector(a.hash).getBoundingClientRect().top<document.querySelector('.site-head').offsetHeight+30).pop();links.forEach(a=>a.classList.toggle('active',a===current))}
addEventListener('scroll',highlight);highlight();


const requestedDeck=new URLSearchParams(location.search).get('play');
if(requestedDeck==='first'||requestedDeck==='second'){
  history.replaceState(null,'',location.pathname+location.hash);
  show(0,requestedDeck);
}
