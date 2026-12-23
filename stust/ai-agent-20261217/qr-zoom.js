// 點選 QR Code 放大全螢幕，方便投影時讓學生掃描。點任意處或按 Esc 關閉。
(function(){
  function open(src,alt,note){
    var o=document.createElement('div');
    o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('aria-label',alt);o.tabIndex=-1;
    o.style.cssText='position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2vh;background:rgba(8,28,24,.94);cursor:zoom-out;padding:3vh';
    var big=document.createElement('img');big.src=src;big.alt=alt;
    big.style.cssText='width:min(86vw,78vh);height:min(86vw,78vh);background:#fff;padding:min(2.5vw,2.5vh);border-radius:12px;image-rendering:pixelated';
    var p=document.createElement('p');p.textContent=(note?note+'　':'')+'點任意處或按 Esc 關閉';
    p.style.cssText='margin:0;color:#dfefa6;font:700 clamp(16px,2.6vh,28px)/1.4 "PingFang TC",sans-serif;text-align:center';
    o.append(big,p);document.body.appendChild(o);
    var prev=document.activeElement;
    function close(){o.remove();document.removeEventListener('keydown',key);if(prev&&prev.focus)prev.focus()}
    function key(e){if(e.key==='Escape')close()}
    o.addEventListener('click',close);document.addEventListener('keydown',key);o.focus();
  }
  document.querySelectorAll('img[data-zoom]').forEach(function(img){
    img.style.cursor='zoom-in';img.tabIndex=0;img.setAttribute('role','button');
    img.title='點選放大 QR Code';
    function go(){open(img.currentSrc||img.src,img.alt,img.dataset.zoom)}
    img.addEventListener('click',go);
    img.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}});
  });
})();
