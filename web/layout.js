/* Choose the interaction layout before the first paint, including direct scene links. */
(()=>{
  const narrow=matchMedia('(max-width: 770px)');
  const coarse=matchMedia('(pointer: coarse)');
  const smallTouchScreen=matchMedia('(max-width: 1024px), (max-width: 1366px) and (max-height: 640px)');
  function update(){
    const mobile=narrow.matches||coarse.matches||(navigator.maxTouchPoints>0&&smallTouchScreen.matches);
    const layout=mobile?'mobile':'desktop';
    if(document.documentElement.dataset.layout!==layout){
      document.documentElement.dataset.layout=layout;
      window.dispatchEvent(new Event('atlas-layout'));
    }
  }
  for(const query of [narrow,coarse,smallTouchScreen])query.addEventListener('change',update);
  window.NJLayout={get mobile(){return document.documentElement.dataset.layout==='mobile'}};
  update();
})();
