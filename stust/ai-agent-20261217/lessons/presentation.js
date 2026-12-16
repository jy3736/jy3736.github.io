// Moving the pointer, touching the slide or using Tab brings controls back.
for (const viewer of document.querySelectorAll('#screen,#slide-player,#show,#deck')) {
  const tools = viewer.id === "deck" ? viewer.querySelectorAll(".controls,h2,.podcast") : viewer.querySelectorAll(':scope > :is(.controls,.podcast,.show-label,.slide-controls), #screen > div');
  for (const bar of tools) bar.classList.add('project-tools');
  let timer;
  function reveal(event) {
    clearTimeout(timer);
    viewer.classList.remove('quiet');
    if (event?.type === 'pointermove' && event.pointerType === 'mouse' && event.target.closest('.project-tools')) return;
    if (!viewer.hidden && (viewer.id === 'show' || viewer.open || viewer.classList.contains("showing"))) {
      timer = setTimeout(() => viewer.classList.add('quiet'), 2200);
    }
  }
  if (viewer.id === 'deck') {
    new MutationObserver(([change]) => {
      if (viewer.classList.contains('showing') !== change.oldValue?.split(' ').includes('showing')) reveal();
    }).observe(viewer,{attributeOldValue:true,attributeFilter:['class']});
  } else {
    new MutationObserver(reveal).observe(viewer,{attributeFilter:['hidden','open']});
  }
  for (const event of ['pointermove','pointerdown','focusin','focusout']) viewer.addEventListener(event,reveal);
  viewer.addEventListener('keydown', event => {
    if (event.key === 'Tab' || event.target.closest('audio')) {
      reveal();
      // Keep keyboard navigation visible until the next pointer or slide action.
      setTimeout(() => clearTimeout(timer), 0);
    } else if (['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) {
      reveal();
    }
  });
  for (const bar of tools) bar.addEventListener('pointerleave',reveal);
}
