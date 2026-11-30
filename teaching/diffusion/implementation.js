(() => {
  'use strict';
  for (const button of document.querySelectorAll('.copy-cell')) {
    button.addEventListener('click', async () => {
      const pane=button.closest('.code-pane');
      const lines=Array.from(pane.querySelectorAll('.source-line'), line => line.textContent===' ' ? '' : line.textContent);
      const status=pane.querySelector('.copy-status');
      try {
        await navigator.clipboard.writeText(lines.join('\n')+'\n');
        status.textContent='Copied';
      } catch {
        status.textContent='Select the code to copy';
      }
      setTimeout(() => {status.textContent='';},2500);
    });
  }
  if ('IntersectionObserver' in window) {
    const links=Array.from(document.querySelectorAll('.guide-contents a'));
    const visible=new Map();
    const observer=new IntersectionObserver(entries => {
      for (const entry of entries) visible.set(entry.target.id,entry.isIntersecting);
      const current=links.find(link=>visible.get(link.hash.slice(1)));
      if (!current) return;
      for (const link of links) {
        if (link===current) link.setAttribute('aria-current','location');
        else link.removeAttribute('aria-current');
      }
    },{rootMargin:'-5% 0px -65% 0px'});
    for (const link of links) {
      const chapter=document.getElementById(link.hash.slice(1));
      if (chapter) observer.observe(chapter);
    }
  }
})();
