async ({rounds, jumps}) => {
  // Generated PDF only. Attribute counts to distinct page requests and
  // active JPEG URLs, never to total browser memory or server bandwidth.
  const { PDFDocument } = await import('./vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js');
  const { openBytes } = await import('./pdfkit.js');
  const { Reader } = await import('./reader.js?v=' + document.documentElement.dataset.entryV);
  const pdf = await PDFDocument.create();
  for (let n=0; n<360; n++) {
    const pg = pdf.addPage(n%31===30 ? [820,600] : [600,800]);
    pg.drawText('Reader QA / page ' + (n+1), {x:60,y:500,size:22});
  }
  const bytes = await pdf.save();
  const active = new Set(), summaries = [];
  const create = URL.createObjectURL, revoke = URL.revokeObjectURL;
  URL.createObjectURL = blob => {
    const url = create.call(URL, blob);
    if (blob.type === 'image/jpeg') active.add(url);
    return url;
  };
  URL.revokeObjectURL = url => { active.delete(url); revoke.call(URL, url); };
  const frame = () => new Promise(resolve=>requestAnimationFrame(resolve));
  async function until(fn, why) {
    const limit = performance.now()+8000;
    while (!fn()) {
      if (performance.now()>limit) throw new Error(why);
      await frame();
    }
  }
  try {
    for (let round=0; round<rounds; round++) {
      const doc=await openBytes(bytes);
      const reads=new Set(), get=doc.getPage.bind(doc);
      doc.getPage=n=>{reads.add(n);return get(n)};
      const r=new Reader(document.body,{doc,id:'long',title:'QA',prefs:{fitText:false}});
      let sized;
      const initial=r.sizeAll.bind(r);
      r.sizeAll=(...args)=>sized=initial(...args);
      await r.start();
      await sized;
      const first=reads.size;
      if (first>20) throw new Error('unexpected initial page requests '+first);
      await until(()=>!r.pumping && r.pages[0].tl, 'first page');
      let peak=0, peakSnaps=0;
      for (let i=0; i<jumps; i++) {
        const n=[300,30,358,2,185,79,247,0][i%8];
        // Change destinations twice before the first paint can finish.
        for (const target of [(n+71)%359,(n+13)%359,n]) {
          r.scrollToPage(target,.32,false);
          r.update();
        }
        const p=r.pages[n];
        await until(()=>!r.pumping && p.canvas && p.tl &&
          p.tl.textContent.trim()==='Reader QA / page '+(n+1), 'jump '+i+' to '+n);
        const firstLine=r.current();
        if (firstLine.page!==n || (n>0 && Math.abs(firstLine.y-.32)>.008) || !p.sized || p.w!==(n%31===30?820:600))
          throw new Error('wrong page or page geometry '+JSON.stringify([n,firstLine,p.w]));
        const [a,b]=r.inView();
        const count=r.pages.filter(page=>page.canvas).length;
        if (count>b-a+3) throw new Error('retained canvases '+count);
        peak=Math.max(peak,count);
        peakSnaps=Math.max(peakSnaps,active.size);
        if (active.size>b-a+50) throw new Error('distant thumbnails retained');
      }
      // At this viewport 4x zoom needs both a base canvas and a sharp
      // crop. Adjacent pages can keep their base, but not an obsolete crop.
      if (innerWidth >= 1000) {
        r.setZoom(4);
        for (const n of [2,3,4,3]) {
          r.scrollToPage(n,.44,false);
          r.update();
          await until(()=>!r.pumping && r.pages[n].detail, 'sharp crop '+n);
          const detail = r.pages.filter(p=>p.detail);
          if (detail.length!==1 || detail[0].n!==n) throw new Error('offscreen zoom crop');
          const pixels = r.pages.reduce((sum,p)=>sum+
            (p.canvas ? p.canvas.width*p.canvas.height : 0)+
            (p.detail ? p.detail.el.width*p.detail.el.height : 0),0);
          if (pixels>40000000) throw new Error('zoom canvas budget '+pixels);
        }
      }
      const beforeClose = active.size;
      r.destroy();
      await doc.destroy();
      await frame();
      if (active.size || document.querySelector('.rd') ||
          r.pages.some(p=>p.canvas || p.tl || p.detail || p.snap)) throw new Error('resources after close');
      summaries.push({first,peak,peakSnaps,beforeClose,afterClose:active.size});
    }
    return summaries;
  } finally {
    URL.createObjectURL = create;
    URL.revokeObjectURL = revoke;
  }
}
