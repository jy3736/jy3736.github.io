(() => {

const themeKey = 'stust-workshop-1217-theme';
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
function readTheme(){
  try {
    const saved = localStorage.getItem(themeKey);
    if(saved === 'light' || saved === 'dark') return saved;
  } catch {}
  return systemTheme.matches ? 'dark' : 'light';
}
document.documentElement.dataset.theme = readTheme();

const script=document.currentScript;
const page=script.dataset.page;
const main=page==='index';
if(!main && window.self!==window.top) {
  document.documentElement.classList.add('embedded');
  return;
}
const base=main?'':'index.html';
const head=document.createElement('header');
head.className='site-head';
head.setAttribute('role','banner');
head.innerHTML=`<div class="wrap bar">
<a class="brand" aria-label="智慧雨林學生專題工作坊首頁" href="${base}#top"><i></i>智慧雨林<span>學生專題工作坊</span></a>
<nav aria-label="工作坊導覽">
<a href="overview.html">工作坊簡介</a>
<a href="${base}#concept">第一場</a>
<a href="${base}#hands-on">潮汐帶做</a>
<a href="${base}#week2">第二場</a>
<a href="${base}#lab">延伸練習</a>
<a href="survey.html">問卷</a>
</nav>
<div class="actions"><button class="theme" type="button"></button><button data-play="first">12/17 放映</button><button data-play="second">12/24 放映</button></div></div>`;
script.before(head);
if(!main){
  head.querySelector('a[href="'+page+'.html"]').setAttribute('aria-current','page');
  for(const button of head.querySelectorAll('[data-play]')){
    button.onclick=()=>location.assign('index.html?play='+button.dataset.play+(button.dataset.play==='first'?'#concept':'#week2'));
  }
}
function offset(){document.documentElement.style.scrollPaddingTop=(head.offsetHeight+12)+'px'}
offset();
new ResizeObserver(offset).observe(head);
// The handout and projector share one preference, including across lesson tabs.
const switches = document.querySelectorAll('button.theme');
function applyTheme(mode) {
  document.documentElement.dataset.theme = mode;
  const dark = mode === 'dark';
  for (const button of switches) {
    button.textContent = dark ? '☀ 淺色' : '☾ 深色';
    button.setAttribute('aria-label', dark ? '切換為淺色' : '切換為深色');
  }
}
for (const button of switches) {
  button.onclick = () => {
    const mode = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(mode);
    try { localStorage.setItem(themeKey, mode); } catch {}
  };
}
applyTheme(document.documentElement.dataset.theme);
systemTheme.addEventListener('change', () => applyTheme(readTheme()));
addEventListener('storage', event => {
  if (event.key === themeKey || event.key === null) applyTheme(readTheme());
});

})();
