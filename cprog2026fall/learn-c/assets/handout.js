// Learn-C handout script (generated pages load it from assets/). Behavior mirrors the Learn-Dart
// handouts: theme, font size and sidebar state persist per browser; TOC follows the reading position.
(function(){
  var root=document.documentElement,key='learn-c-theme';
  var themeBtn=document.querySelector('button.theme');
  if(themeBtn)themeBtn.addEventListener('click',function(){
    var dark=root.dataset.theme?root.dataset.theme==='dark':matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme=dark?'light':'dark';
    try{localStorage.setItem(key,root.dataset.theme);}catch(e){}
  });
  var sbKey='learn-c-sidebar';
  function setSb(hidden){if(hidden)root.dataset.sidebar='hidden';else delete root.dataset.sidebar;}
  [['button.sidebar-hide',true],['button.sidebar-show',false]].forEach(function(pair){
    var b=document.querySelector(pair[0]);if(!b)return;
    b.addEventListener('click',function(){
      setSb(pair[1]);
      try{localStorage.setItem(sbKey,pair[1]?'hidden':'shown');}catch(e){}
      var other=document.querySelector(pair[1]?'button.sidebar-show':'button.sidebar-hide');if(other)other.focus();
    });
  });
  var fsKey='learn-c-fontsize',fsBtns=document.querySelectorAll('.fontsize button');
  function setFs(v){
    if(v==='normal')delete root.dataset.fs;else root.dataset.fs=v;
    fsBtns.forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.fs===v));});
  }
  setFs(root.dataset.fs||'normal');
  fsBtns.forEach(function(b){b.addEventListener('click',function(){
    setFs(b.dataset.fs);
    try{localStorage.setItem(fsKey,b.dataset.fs);}catch(e){}
  });});
  document.querySelectorAll('button.copy').forEach(function(btn){
    btn.addEventListener('click',function(){
      var text=btn.closest('figure').querySelector('pre').innerText;
      var done=function(){btn.textContent='已複製 ✓';setTimeout(function(){btn.textContent='複製';},1500);};
      if(navigator.clipboard){navigator.clipboard.writeText(text).then(done,fallback);}else{fallback();}
      function fallback(){var t=document.createElement('textarea');t.value=text;document.body.appendChild(t);t.select();
        try{document.execCommand('copy');done();}catch(e){}document.body.removeChild(t);}
    });
  });
  var links=document.querySelectorAll('.toc a');
  if(links.length&&'IntersectionObserver' in window){
    var map={};links.forEach(function(a){map[a.getAttribute('href').slice(1)]=a;});
    var io=new IntersectionObserver(function(entries){entries.forEach(function(en){
      if(en.isIntersecting){links.forEach(function(a){a.classList.remove('active');});
        var a=map[en.target.id];if(a)a.classList.add('active');}
    });},{rootMargin:'-20% 0px -70% 0px'});
    document.querySelectorAll('main h2[id]').forEach(function(h){io.observe(h);});
  }
  window.addEventListener('beforeprint',function(){document.querySelectorAll('details').forEach(function(d){d.open=true;});});
  // Only one audio plays at a time (sidebar overview vs in-page task audio).
  document.addEventListener('play',function(e){document.querySelectorAll('audio').forEach(function(a){if(a!==e.target)a.pause();});},true);
  // Podcast player in the sidebar.
  var audio=document.getElementById('podcast-audio');
  if(audio){
    var playBtn=document.getElementById('tocAudioPlay');
    var timeDisplay=document.getElementById('tocAudioTime');
    var progressWrap=document.getElementById('tocAudioProgressWrap');
    var progressBar=document.getElementById('tocAudioProgressBar');
    var speedBtns=document.querySelectorAll('.toc-speed-btn');
    var fallbackTotal=timeDisplay?timeDisplay.textContent.split(' / ')[1]:'00:00';
    function fmt(s){
      if(isNaN(s)||!isFinite(s))return '00:00';
      var m=Math.floor(s/60),sec=Math.floor(s%60);
      return (m<10?'0':'')+m+':'+(sec<10?'0':'')+sec;
    }
    function updateUI(){
      var total=audio.duration&&isFinite(audio.duration)?fmt(audio.duration):fallbackTotal;
      if(timeDisplay)timeDisplay.textContent=fmt(audio.currentTime)+' / '+total;
      var pct=audio.duration?(audio.currentTime/audio.duration)*100:0;
      if(progressBar)progressBar.style.width=pct+'%';
      if(progressWrap){progressWrap.setAttribute('aria-valuenow',String(Math.round(pct)));progressWrap.setAttribute('aria-valuetext',fmt(audio.currentTime));}
    }
    function setPlaying(p){if(!playBtn)return;playBtn.textContent=p?'⏸':'▶';playBtn.setAttribute('aria-label',p?'暫停':'播放');}
    function seekTo(t){var max=audio.duration&&isFinite(audio.duration)?audio.duration:t;audio.currentTime=Math.max(0,Math.min(max,t));updateUI();}
    if(playBtn)playBtn.addEventListener('click',function(){if(audio.paused)audio.play();else audio.pause();});
    audio.addEventListener('play',function(){setPlaying(true);});
    audio.addEventListener('pause',function(){setPlaying(false);});
    audio.addEventListener('ended',function(){setPlaying(false);});
    ['timeupdate','loadedmetadata','durationchange'].forEach(function(ev){audio.addEventListener(ev,updateUI);});
    if(progressWrap){
      progressWrap.addEventListener('click',function(e){
        if(!audio.duration)return;
        var r=progressWrap.getBoundingClientRect();
        seekTo(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*audio.duration);
      });
      progressWrap.addEventListener('keydown',function(e){
        var step={ArrowRight:5,ArrowUp:5,ArrowLeft:-5,ArrowDown:-5}[e.key];
        if(e.key==='Home'){e.preventDefault();seekTo(0);}
        else if(e.key==='End'&&audio.duration){e.preventDefault();seekTo(audio.duration);}
        else if(step){e.preventDefault();seekTo(audio.currentTime+step);}
      });
    }
    speedBtns.forEach(function(btn){
      btn.addEventListener('click',function(){
        var spd=parseFloat(btn.dataset.speed);if(!spd)return;
        audio.playbackRate=spd;audio.defaultPlaybackRate=spd;
        speedBtns.forEach(function(b){var on=Math.abs(parseFloat(b.dataset.speed)-spd)<0.01;
          b.classList.toggle('active',on);b.setAttribute('aria-pressed',on?'true':'false');});
      });
    });
  }
  // Slide viewer: buttons, arrow keys, swipe, click to advance, fullscreen.
  document.querySelectorAll('.slide-deck').forEach(function(deck){
    var slides;try{slides=JSON.parse(deck.querySelector('.slide-deck-data').textContent);}catch(e){return;}
    if(!slides.length)return;
    var stage=deck.querySelector('.slide-deck-stage'),img=stage.querySelector('img'),count=deck.querySelector('.slide-deck-count'),
      title=deck.querySelector('.slide-deck-title'),prev=deck.querySelector('[data-step="-1"]'),
      next=deck.querySelector('[data-step="1"]'),full=deck.querySelector('.slide-deck-full'),
      i=Number(deck.getAttribute('data-slide-start'))||0;
    // The image is lazy, so it loads only near the screen. Fetch the next slide after that, not on page open.
    function loaded(){
      stage.removeAttribute('aria-busy');
      if(i+1<slides.length){new Image().src=slides[i+1].src;}
    }
    img.addEventListener('load',loaded);
    img.addEventListener('error',function(){stage.removeAttribute('aria-busy');});
    if(img.complete&&img.naturalWidth)loaded();
    function show(n){
      var index=Math.max(0,Math.min(slides.length-1,n)),changed=index!==i;
      i=index;
      if(changed){
        img.src=slides[i].src;
        // The old picture stays up until the new one arrives; CSS dims it and shows a spinner.
        if(!img.complete)stage.setAttribute('aria-busy','true');
      }
      img.alt='第 '+(i+1)+' 張：'+slides[i].title;
      count.textContent=(i+1)+' / '+slides.length;title.textContent=slides[i].title;
      prev.disabled=i===0;next.disabled=i===slides.length-1;
      if(changed&&slides[i].audio)deck.dispatchEvent(new CustomEvent('slidechange',{detail:slides[i]}));
    }
    prev.addEventListener('click',function(){show(i-1);});
    next.addEventListener('click',function(){show(i+1);});
    img.addEventListener('click',function(){show(i+1);});
    deck.addEventListener('keydown',function(e){
      // On the audio seek bar and speed menu, these keys change their value, not the slide.
      if(e.target.closest('.slide-audio'))return;
      if(e.key==='ArrowRight'||e.key==='PageDown'){show(i+1);e.preventDefault();}
      else if(e.key==='ArrowLeft'||e.key==='PageUp'){show(i-1);e.preventDefault();}
      else if(e.key==='Home'){show(0);e.preventDefault();}
      else if(e.key==='End'){show(slides.length-1);e.preventDefault();}
    });
    var startX=null;
    deck.addEventListener('touchstart',function(e){startX=e.target.closest('.slide-audio')?null:e.touches[0].clientX;},{passive:true});
    deck.addEventListener('touchend',function(e){
      if(startX===null)return;var dx=e.changedTouches[0].clientX-startX;
      if(Math.abs(dx)>40)show(dx<0?i+1:i-1);startX=null;
    });
    // Native fullscreen where supported (webkit prefix for Safari); otherwise a fixed overlay (iPhone).
    var req=deck.requestFullscreen||deck.webkitRequestFullscreen;
    function fsEl(){return document.fullscreenElement||document.webkitFullscreenElement;}
    // In full screen the control bar floats over the slide and fades after 2.5 s without input.
    var idle=null,returnFocus=null;
    function wake(){
      deck.classList.remove('bar-idle');clearTimeout(idle);
      if(deck.classList.contains('is-full'))idle=setTimeout(function(){deck.classList.add('bar-idle');},2500);
    }
    ['mousemove','touchstart','keydown'].forEach(function(ev){deck.addEventListener(ev,wake,{passive:true});});
    function setFull(on){
      var wasFull=deck.classList.contains('is-full');
      deck.classList.toggle('is-full',on);wake();document.documentElement.style.overflow=on?'hidden':'';
      full.textContent=on?'✕ 離開全螢幕':'⛶ 全螢幕';full.setAttribute('aria-label',on?'離開全螢幕':'全螢幕');
      if(on)deck.focus();
      else if(wasFull&&returnFocus){returnFocus.focus();returnFocus=null;}
    }
    full.addEventListener('click',function(){
      if(fsEl()===deck){(document.exitFullscreen||document.webkitExitFullscreen).call(document);}
      else if(deck.classList.contains('is-full')){setFull(false);}
      else if(req){returnFocus=document.activeElement;var p=req.call(deck);if(p&&p.catch)p.catch(function(){setFull(true);});}
      else{returnFocus=document.activeElement;setFull(true);}
    });
    ['fullscreenchange','webkitfullscreenchange'].forEach(function(ev){
      document.addEventListener(ev,function(){setFull(fsEl()===deck);});
    });
    deck.addEventListener('keydown',function(e){
      if(e.key==='Escape'&&deck.classList.contains('is-full')&&!fsEl()){setFull(false);e.preventDefault();}
    });
    show(i);
  });
  // Slide audio: own controls instead of the browser's, because Chrome keeps key presses made inside
  // its controls from the page (Esc would not leave the full-screen overlay).
  var slideAudios=[].slice.call(document.querySelectorAll('.slide-audio audio'));
  slideAudios.forEach(function(audio){
    function clock(s){s=Math.floor(s);return (s<600?'0':'')+Math.floor(s/60)+':'+(s%60<10?'0':'')+s%60;}
    function seconds(duration){var parts=duration.split(':');return parts[0]*60+Number(parts[1]);}
    var label=audio.getAttribute('aria-label'),time=audio.parentNode.querySelector('.slide-audio-time'),
      length=seconds(time.textContent),box=document.createElement('div');
    box.className='slide-audio-controls';
    box.innerHTML='<button type="button" class="slide-audio-play">▶</button>'+
      '<input type="range" min="0" max="'+length+'" step="1" value="0">'+
      '<select aria-label="播放速度">'+['0.8','1.0','1.25','1.5'].map(function(s){
        return '<option value="'+s+'"'+(s==='1.0'?' selected':'')+'>'+s+'x</option>';}).join('')+'</select>';
    var play=box.children[0],seek=box.children[1],speed=box.children[2];
    seek.setAttribute('aria-label','播放進度：'+label);
    function update(){
      var now=Math.min(audio.currentTime,length);
      seek.value=now;seek.setAttribute('aria-valuetext',clock(now)+'，全長 '+clock(length));
      time.textContent=clock(now)+' / '+clock(length);
      play.textContent=audio.paused?'▶':'⏸';
      play.setAttribute('aria-label',(audio.paused?'播放：':'暫停：')+label);
    }
    play.addEventListener('click',function(){
      if(!audio.paused){audio.pause();return;}
      var p=audio.play();
      // Pausing before the audio has loaded also rejects (AbortError); that is not a failure.
      if(p&&p.catch)p.catch(function(e){if(e.name!=='AbortError')time.textContent='無法播放，請檢查網路後再試';});
    });
    seek.addEventListener('input',function(){audio.currentTime=Number(seek.value);update();});
    speed.addEventListener('change',function(){
      slideAudios.forEach(function(a){
        a.defaultPlaybackRate=a.playbackRate=Number(speed.value);
        a.parentNode.querySelector('select').value=speed.value;
      });
    });
    var deck=audio.closest('.slide-deck[data-slide-start]');
    if(deck)deck.addEventListener('slidechange',function(e){
      var slide=e.detail;
      audio.pause();
      label='投影片語音講解：'+slide.title;
      length=seconds(slide.audio.duration);
      audio.setAttribute('aria-label',label);
      seek.setAttribute('aria-label','播放進度：'+label);
      seek.max=length;
      audio.src=slide.audio.src;
      audio.load();
      update();
    });
    ['play','pause','ended','timeupdate','seeked'].forEach(function(ev){audio.addEventListener(ev,update);});
    audio.parentNode.appendChild(box);audio.controls=false;update();
  });
  // On pages with slide audio, only one recording plays at a time (including the sidebar podcast).
  if(slideAudios.length)document.addEventListener('play',function(e){
    document.querySelectorAll('audio').forEach(function(a){if(a!==e.target)a.pause();});
  },true);
  // Step-through figures (tools/anim_figures.py): each step swaps classes and values that the build precomputed.
  document.querySelectorAll('figure.anim').forEach(function(fig){
    // The figure is only visible full screen (.anim-fullscreen); its .anim-open button is all the page shows.
    var figSvg=fig.querySelector('.anim-stage svg'),figBox=figSvg&&figSvg.viewBox&&figSvg.viewBox.baseVal;
    if(figBox&&figBox.height)figSvg.style.setProperty('--anim-min-h',Math.round(figBox.height*0.7)+'px');
    var full=fig.querySelector('.anim-full'),opener=fig.parentNode.querySelector('.anim-open'),savedOverflow='',onOpen=null,onClose=null;
    function fsElement(){return document.fullscreenElement||document.webkitFullscreenElement;}
    // 符合畫面: shrinks the drawing below its 70% floor so all of it fits the stage. Shown only when the drawing would scroll.
    var fitKey='anim-fit',fitBtn=document.createElement('button'),stageEl=fig.querySelector('.anim-stage');
    fitBtn.type='button';fitBtn.className='anim-fit-btn';fitBtn.innerHTML='⤢<span class="anim-btn-label"> 符合畫面</span>';
    fitBtn.setAttribute('aria-label','整張圖縮小到畫面內，不用捲動');
    full.parentNode.insertBefore(fitBtn,full);
    function updateFit(){
      var on=false;try{on=localStorage.getItem(fitKey)==='1';}catch(e){}
      fig.classList.toggle('anim-fit',on);fitBtn.setAttribute('aria-pressed',on?'true':'false');
      if(!stageEl||!fig.classList.contains('anim-fullscreen'))return;
      fig.classList.remove('anim-fit');
      var needed=stageEl.scrollHeight>stageEl.clientHeight+1||stageEl.scrollWidth>stageEl.clientWidth+1;
      fig.classList.toggle('anim-fit',on);fitBtn.hidden=!needed;
    }
    fitBtn.addEventListener('click',function(){
      var on=!fig.classList.contains('anim-fit');
      try{localStorage.setItem(fitKey,on?'1':'0');}catch(e){}
      fig.classList.toggle('anim-fit',on);fitBtn.setAttribute('aria-pressed',on?'true':'false');
    });
    window.addEventListener('resize',function(){if(fig.classList.contains('anim-fullscreen')){if(refocus)refocus();updateFit();}});
    var refocus=null;
    function setFull(on){
      var was=fig.classList.contains('anim-fullscreen');
      if(on&&!was)savedOverflow=document.documentElement.style.overflow;
      fig.classList.toggle('anim-fullscreen',on);
      if(on){document.documentElement.style.overflow='hidden';if(!was)fig.focus({preventScroll:true});if(onOpen)onOpen();updateFit();}
      else if(was){document.documentElement.style.overflow=savedOverflow;if(onClose)onClose();opener.focus({preventScroll:true});}
    }
    function closeFull(){
      if(fsElement()===fig){var exit=document.exitFullscreen||document.webkitExitFullscreen;if(exit)exit.call(document);}
      else setFull(false);
    }
    full.addEventListener('click',closeFull);
    opener.addEventListener('click',function(){
      setFull(true);
      var request=fig.requestFullscreen||fig.webkitRequestFullscreen;
      if(request){try{var result=request.call(fig);if(result&&result.catch)result.catch(function(){/* CSS overlay remains available. */});}catch(e){/* CSS overlay remains available. */}}
    });
    ['fullscreenchange','webkitfullscreenchange'].forEach(function(event){
      document.addEventListener(event,function(){if(fsElement()===fig)setFull(true);else if(fig.classList.contains('anim-fullscreen'))setFull(false);});
    });
    fig.addEventListener('keydown',function(e){
      if(!fig.classList.contains('anim-fullscreen'))return;
      if(e.key==='Escape'){closeFull();e.preventDefault();}
      if(e.key==='Tab'){
        var buttons=Array.from(fig.querySelectorAll('button:not(:disabled)')),a=buttons[0],b=buttons[buttons.length-1];
        if(e.shiftKey&&(document.activeElement===a||document.activeElement===fig)){b.focus();e.preventDefault();}
        else if(!e.shiftKey&&document.activeElement===b){a.focus();e.preventDefault();}
      }
    });
    var steps;try{steps=JSON.parse(fig.querySelector('.anim-data').textContent);}catch(e){return;}
    if(steps.length<2)return;
    var els=fig.querySelectorAll('[data-k]'),say=fig.querySelector('.anim-say'),count=fig.querySelector('.anim-count'),
      prev=fig.querySelector('[data-act="prev"]'),next=fig.querySelector('[data-act="next"]'),
      first=fig.querySelector('[data-act="first"]'),play=fig.querySelector('[data-act="play"]'),i=0,timer=null;
    function show(n){
      i=Math.max(0,Math.min(steps.length-1,n));var st=steps[i];
      els.forEach(function(el){
        var k=el.getAttribute('data-k'),c=st.cls[k]||'';
        el.setAttribute('class',(el.getAttribute('data-base')+' '+c).trim());
        if(k in st.text){var v=el.querySelector('.v');if(v)v.textContent=st.text[k];}
      });
      var active=fig.querySelector('.anim-ln.cur'),pane=fig.querySelector('.anim-code');
      if(active&&pane&&fig.querySelector('.anim-io'))pane.scrollTop=Math.max(0,active.offsetTop-pane.offsetTop-pane.clientHeight/2);
      say.innerHTML=st.say;count.textContent=(i+1)+' / '+steps.length;
      zoom(follow);
      prev.disabled=first.disabled=i===0;next.disabled=i===steps.length-1;
      if(i===steps.length-1)stop();
    }
    // Scroll the drawing so this step's changed (else highlighted) cells or current node are in view.
    var stage=fig.querySelector('.anim-stage');
    function follow(){
      if(!stage||!stage.clientHeight)return;
      if(i===0){stage.scrollTo(0,0);return;}
      var hot=stage.querySelectorAll('.cell.changed:not(.off),.fnode.cur');
      if(!hot.length)hot=stage.querySelectorAll('.cell.hl:not(.off)');
      if(!hot.length)return;
      var box=stage.getBoundingClientRect(),l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
      hot.forEach(function(el){var q=el.getBoundingClientRect();l=Math.min(l,q.left);t=Math.min(t,q.top);r=Math.max(r,q.right);b=Math.max(b,q.bottom);});
      function delta(lo,hi,from,size){
        lo-=from;hi-=from;
        if(lo>=0&&hi<=size)return 0;
        return hi-lo>size?lo:(lo+hi-size)/2;
      }
      stage.scrollTo(stage.scrollLeft+delta(l,r,box.left,stage.clientWidth),stage.scrollTop+delta(t,b,box.top,stage.clientHeight));
    }
    // Each step sets the drawing's viewBox: never magnified past 1.6x, and on memory drawings with 聚焦 on,
    // zoomed to the cells and arrows in use plus the labels under them.
    var svgEl=stage&&stage.querySelector('svg'),zoomFrame=0,zoomInstant=false,zoomBtn=null,fullBox=null;
    if(svgEl&&svgEl.viewBox&&svgEl.viewBox.baseVal&&svgEl.viewBox.baseVal.width){
      var vb0=svgEl.viewBox.baseVal;fullBox={x:vb0.x,y:vb0.y,w:vb0.width,h:vb0.height};
      refocus=function(){zoomInstant=true;zoom(follow);zoomInstant=false;};
    }else svgEl=null;
    if(svgEl&&svgEl.classList.contains('mem')){
      zoomBtn=document.createElement('button');zoomBtn.type='button';zoomBtn.className='anim-fit-btn anim-zoom-btn';
      zoomBtn.innerHTML='⌖<span class="anim-btn-label"> 聚焦</span>';zoomBtn.setAttribute('aria-label','每一步自動放大目前用到的記憶體區域');
      full.parentNode.insertBefore(zoomBtn,fitBtn);
      zoomBtn.addEventListener('click',function(){
        try{localStorage.setItem('anim-zoom',zoomOn()?'0':'1');}catch(e){}
        zoom(follow);
      });
    }
    function zoomOn(){try{return localStorage.getItem('anim-zoom')!=='0';}catch(e){return true;}}
    function targetBox(){
      var F=fullBox,box=(zoomBtn&&zoomOn()&&i>0&&activeBox())||{x:F.x,y:F.y,w:F.w,h:F.h};
      // Never magnify past 1.6x: grow the box around its center instead.
      var sz=stageSize(),W=sz.W,H=sz.H,f=W>0&&H>0?Math.min(W/box.w,H/box.h)/1.6:0;
      if(f>1){box.x-=box.w*(f-1)/2;box.y-=box.h*(f-1)/2;box.w*=f;box.h*=f;}
      // Keep the box inside the drawing; a box bigger than the drawing stays centered on it, so the 1.6x cap holds.
      box.x=box.w>=F.w?F.x-(box.w-F.w)/2:Math.max(F.x,Math.min(box.x,F.x+F.w-box.w));
      box.y=box.h>=F.h?F.y-(box.h-F.h)/2:Math.max(F.y,Math.min(box.y,F.y+F.h-box.h));
      return box;
    }
    // Drawing area of the stage, counting scrollbar space (it goes away once the drawing fits); at most 760px wide.
    function stageSize(){
      var cs=getComputedStyle(stage);
      return {W:Math.min(stage.offsetWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight),760),
        H:stage.offsetHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom)};
    }
    // Smallest scale for this step: 0.7x, or less when that is the only way to show all of the step's
    // changed (else highlighted) cells or current node at once.
    function floorScale(){
      var hot=svgEl.querySelectorAll('.cell.changed:not(.off),.fnode.cur');
      if(!hot.length)hot=svgEl.querySelectorAll('.cell.hl:not(.off)');
      if(!hot.length)return 0.7;
      var l=Infinity,t=Infinity,r=-Infinity,b=-Infinity,sz=stageSize();
      hot.forEach(function(el){var q=el.getBBox();l=Math.min(l,q.x);t=Math.min(t,q.y);r=Math.max(r,q.x+q.width);b=Math.max(b,q.y+q.height);});
      return Math.max(0.3,Math.min(0.7,sz.H/(b-t+20),sz.W/(r-l+20)));
    }
    function activeBox(){
      var cells=[],parts=[];
      svgEl.querySelectorAll('.cell:not(.off)').forEach(function(el){var q=el.getBBox();cells.push(q);parts.push(q);});
      if(!cells.length)return null;
      svgEl.querySelectorAll('.ptr:not(.off)').forEach(function(el){parts.push(el.getBBox());});
      svgEl.querySelectorAll('.mem-bracket,.mem-group').forEach(function(el){
        var q=el.getBBox();
        if(cells.some(function(c){return q.y>=c.y+c.height-8&&q.y<=c.y+c.height+50&&q.x<c.x+c.width&&q.x+q.width>c.x;}))parts.push(q);
      });
      var l=Infinity,t=Infinity,r=-Infinity,b=-Infinity,pad=18;
      parts.forEach(function(q){l=Math.min(l,q.x);t=Math.min(t,q.y);r=Math.max(r,q.x+q.width);b=Math.max(b,q.y+q.height);});
      return {x:l-pad,y:t-pad,w:r-l+2*pad,h:b-t+2*pad};
    }
    function zoom(done){
      if(!svgEl){done();return;}
      if(zoomBtn)zoomBtn.setAttribute('aria-pressed',zoomOn()?'true':'false');
      if(!fig.classList.contains('anim-fullscreen')){done();return;}
      var to=targetBox(),floor=floorScale(),cur=svgEl.viewBox.baseVal,from={x:cur.x,y:cur.y,w:cur.width,h:cur.height};
      function apply(q){
        svgEl.setAttribute('viewBox',[q.x,q.y,q.w,q.h].map(function(n){return Math.round(n*10)/10;}).join(' '));
        svgEl.style.setProperty('--anim-min-h',Math.round(q.h*floor)+'px');
      }
      function finish(){done();updateFit();}
      cancelAnimationFrame(zoomFrame);
      if(zoomInstant||window.matchMedia('(prefers-reduced-motion: reduce)').matches){apply(to);finish();return;}
      var t0=null;
      zoomFrame=requestAnimationFrame(function tick(t){
        if(t0===null)t0=t;
        var p=Math.min(1,(t-t0)/350),e=p<.5?2*p*p:1-Math.pow(-2*p+2,2)/2;
        apply({x:from.x+(to.x-from.x)*e,y:from.y+(to.y-from.y)*e,w:from.w+(to.w-from.w)*e,h:from.h+(to.h-from.h)*e});
        if(p<1)zoomFrame=requestAnimationFrame(tick);else finish();
      });
    }
    function stop(){clearInterval(timer);timer=null;play.textContent='▶ 自動播放';play.setAttribute('aria-pressed','false');}
    function start(){
      if(i===steps.length-1)show(0);
      play.textContent='⏸ 暫停';play.setAttribute('aria-pressed','true');
      timer=setInterval(function(){show(i+1);},2600);
    }
    prev.addEventListener('click',function(){stop();show(i-1);});
    next.addEventListener('click',function(){stop();show(i+1);});
    first.addEventListener('click',function(){stop();show(0);});
    play.addEventListener('click',function(){timer?stop():start();});
    fig.addEventListener('keydown',function(e){
      if(e.target.closest('button')&&(e.key===' '||e.key==='Enter'))return;
      if(e.key==='ArrowRight'){stop();show(i+1);e.preventDefault();}
      else if(e.key==='ArrowLeft'){stop();show(i-1);e.preventDefault();}
      else if(e.key==='Home'){stop();show(0);e.preventDefault();}
      else if(e.key==='End'){stop();show(steps.length-1);e.preventDefault();}
    });
    // Closing pauses; opening re-centers the code pane, which cannot be measured while hidden.
    onOpen=function(){zoomInstant=true;show(i);zoomInstant=false;};onClose=stop;
    var sx=null;
    fig.addEventListener('touchstart',function(e){sx=e.touches[0].clientX;},{passive:true});
    fig.addEventListener('touchend',function(e){
      if(sx===null)return;var dx=e.changedTouches[0].clientX-sx;
      if(Math.abs(dx)>50){stop();show(dx<0?i+1:i-1);}sx=null;
    });
    show(0);
  });
})();
