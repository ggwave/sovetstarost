(function(){
  'use strict';
  const body=document.body;
  const header=document.querySelector('.site-header');
  const progress=document.createElement('div');
  progress.className='site-scroll-progress';
  progress.setAttribute('aria-hidden','true');
  body.prepend(progress);

  const currentPage=body.dataset.page;
  if(currentPage){
    const active=document.querySelector('[data-nav="'+currentPage+'"]');
    if(active){active.classList.add('is-current');active.setAttribute('aria-current','page');}
  }

  const reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const revealSelector='.page-hero-copy,.page-hero-visual,.hero-copy,.hero-art,.section-heading,.intro-grid,.org-top,.org-card,.sector-card,.public-plan-card,.public-team-card,.public-feed-card,.public-event-card,.public-document-card,.project-strip,.tracking-form,.home-feature-card,.about-value-card,.about-step,.plan-note,.team-privacy-note,.sectors-footnote,.events-page-note';
  let observer=null;
  function observeReveals(root){
    const nodes=(root.matches&&root.matches(revealSelector)?[root]:[]).concat(root.querySelectorAll?Array.from(root.querySelectorAll(revealSelector)):[]);
    nodes.forEach((node,index)=>{
      if(node.classList.contains('motion-reveal'))return;
      node.classList.add('motion-reveal');
      node.style.setProperty('--motion-delay',Math.min(index%6,5)*65+'ms');
      if(!observer||reduced){node.classList.add('is-visible');return;}
      observer.observe(node);
    });
  }
  if(!reduced&&'IntersectionObserver' in window){
    observer=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{
        if(entry.isIntersecting){entry.target.classList.add('is-visible');observer.unobserve(entry.target);}
      });
    },{threshold:.12,rootMargin:'0px 0px -35px 0px'});
  }
  observeReveals(document);
  if('MutationObserver' in window){
    const mutationObserver=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{if(node.nodeType===1)observeReveals(node);})));
    mutationObserver.observe(document.body,{childList:true,subtree:true});
  }
  const updateScroll=()=>{
    const max=document.documentElement.scrollHeight-window.innerHeight;
    const value=max>0?window.scrollY/max:0;
    progress.style.transform='scaleX('+Math.min(1,Math.max(0,value))+')';
    header&&header.classList.toggle('is-scrolled',window.scrollY>18);
  };
  window.addEventListener('scroll',updateScroll,{passive:true});
  window.addEventListener('resize',updateScroll);
  updateScroll();
  requestAnimationFrame(()=>body.classList.add('is-ready'));

  document.addEventListener('click',event=>{
    const link=event.target.closest('a[href]');
    if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||link.target==='_blank'||link.hasAttribute('download'))return;
    let url;try{url=new URL(link.href,window.location.href);}catch(_){return;}
    if(url.origin!==window.location.origin||url.pathname===window.location.pathname||!url.pathname.endsWith('.html'))return;
    event.preventDefault();
    body.classList.add('is-leaving');
    window.setTimeout(()=>window.location.assign(url.href),180);
  },true);
})();