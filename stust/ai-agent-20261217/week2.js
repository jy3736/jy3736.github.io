(() => {
 const el=id=>document.getElementById(id);
 const pick=el('claim-number'), doc=el('rag-doc'), query=el('rag-input'), key=el('rag-key');
 const entry=()=>questions[pick.selectedIndex];
 function cite(card,parent){
  parent.replaceChildren();
  const link=document.createElement('a');
  link.href=card.url;link.target='_blank';link.rel='noopener';
  link.textContent=card.id+' · '+card.source+' · '+card.loc+' ↗';
  parent.append(link,document.createElement('br'),card.body);
 }
 for(const card of sourceCards){
  const p=document.createElement('p');cite(card,p);el('card-list').append(p);
 }
 function prompt(){
  const c=sourceCards.find(x=>x.id===doc.value);
  const evidence=c?[c.id,c.source,c.loc,c.body,c.url].join('\n'):'沒有找到相關資料。';
  el('rag-message').textContent='只使用下列教學摘要。先判斷依據是否足夠，回答「是／否／資料不足」，說明理由、適用對象、文件代號和位置。不要虛構原文。若無法判定，指出缺少什麼。\n問題：'+query.value+'\n證據：\n'+evidence;
  if(c)cite(c,el('found-card'));else el('found-card').textContent='查無相關摘要，請換詞或補充來源。';
 }
 function options(list,selected){
  doc.replaceChildren(...list.map(c=>new Option(c.id+' '+c.title,c.id)));
  if(!list.length)doc.add(new Option('資料不足',''));
  if(selected)doc.value=selected;
  prompt();
 }
 function choose(){
  const q=entry();el('claim-text').textContent=query.value=q.題目;
  el('my-vote').textContent=key.value='';
  el('claim-solution').open=false;
  el('claim-result').textContent='第 '+q.題號+' 題 · '+q.答案+'。'+q.文件+' ｜ '+q.解析;
  options(sourceCards,q.文件);
 }
 questions.forEach(q=>pick.add(new Option(q.題號+' · '+q.主題,q.題號)));
 pick.onchange=choose;
 el('pick-claim').onclick=()=>{pick.selectedIndex=(pick.selectedIndex+1+Math.floor(Math.random()*(questions.length-1)))%questions.length;choose()};
 el('claim-vote').onclick=e=>{if(e.target.tagName==='BUTTON')el('my-vote').textContent='我的初判：'+e.target.textContent+'。往下查文件，再回頭比較。'};
 doc.onchange=query.oninput=prompt;
 function search(){
  const terms=key.value.trim().toLowerCase().split(/[、，,\s]+/);
  options(sourceCards.filter(c=>terms.every(t=>[c.id,c.title,c.body,c.source,c.loc].join(' ').toLowerCase().includes(t))));
 }
 key.oninput=search;el('rag-search').onclick=search;
 el('rag-none').onclick=()=>{query.value='我的英文課期末作業允許用 AI 全文翻譯嗎？';key.value='我的英文課期末作業';search()};
 choose();
})();
