import { installFixture } from './fixture.mjs';
// Production-renderer profile with deterministic IPC fixtures. Reader pages
// are JPEGs of a realistic size, so decoding is included; native process
// startup and real network latency are not.
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { platform, arch, cpus } from 'node:os';

const output = resolve(process.argv[2] ?? 'artifacts/performance/ui');
const runs = Number(process.env.PROFILE_RUNS ?? 5);
const dist = resolve('dist');
// 1280 wide is the site's default resample; originals are often twice that.
const pageWidth = Number(process.env.PROFILE_PAGE_WIDTH ?? 1280);
const pageSize = { width: pageWidth, height: Math.round(pageWidth * 1.414) };
// The site serves covers 250 pixels wide.
const coverSize = { width: 250, height: 354 };
let pageImages = [], coverImages = [];
// Slows the page's main thread by this factor, as a stand-in for a slower device.
const cpuThrottle = Number(process.env.PROFILE_CPU_THROTTLE ?? 1);
await mkdir(output, { recursive: true });
const server = createServer(async (req, res) => {
  try {
    const { pathname, searchParams } = new URL(req.url, 'http://localhost');
    if (pathname === '/remote') {
      // Stands in for the backend image server, which serves covers by their remote address.
      const cover = Number(searchParams.get('u').match(/(\d+)\.webp$/)[1]);
      res.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'no-store' });
      return res.end(coverImages[cover % coverImages.length]);
    }
    const pageIndex = pathname.match(/^\/page\/(\d+)\.jpg$/)?.[1];
    if (pageIndex !== undefined) {
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' });
      return res.end(pageImages[Number(pageIndex) % pageImages.length]);
    }
    let path = resolve(dist, `.${pathname}`);
    if (!path.startsWith(dist + sep)) path = resolve(dist, 'index.html');
    try { if (!(await stat(path)).isFile()) path = resolve(dist, 'index.html'); }
    catch { path = resolve(dist, 'index.html'); }
    const mime = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html', '.svg': 'image/svg+xml' };
    res.writeHead(200, { 'Content-Type': mime[extname(path)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(await readFile(path));
  } catch { res.writeHead(500).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();

/** Page-like images drawn in the browser: panels, screentone and lettering on white. */
async function drawImages({ width, height }, type, count) {
  const page = await browser.newPage();
  const encoded = await page.evaluate(({ width, height, type, count }) => {
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = canvas.getContext('2d');
    let seed = 1;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    return Array.from({ length: count }, () => {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
      for (let panel = 0; panel < 6; panel++) {
        const x = (panel % 2) * (width / 2) + 24, y = Math.floor(panel / 2) * (height / 3) + 24;
        const w = width / 2 - 48, h = height / 3 - 48;
        const tone = ctx.createLinearGradient(x, y, x + w, y + h);
        tone.addColorStop(0, `hsl(0 0% ${30 + random() * 50}%)`);
        tone.addColorStop(1, `hsl(0 0% ${60 + random() * 35}%)`);
        ctx.fillStyle = tone;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = 'rgba(0,0,0,.35)';
        for (let dot = 0; dot < 1500; dot++) ctx.fillRect(x + random() * w, y + random() * h, 2, 2);
        ctx.lineWidth = 6;
        ctx.strokeRect(x, y, w, h);
        ctx.lineWidth = 3;
        for (let stroke = 0; stroke < 40; stroke++) {
          ctx.beginPath();
          ctx.moveTo(x + random() * w, y + random() * h);
          ctx.quadraticCurveTo(x + random() * w, y + random() * h, x + random() * w, y + random() * h);
          ctx.stroke();
        }
        ctx.fillStyle = '#000';
        ctx.font = `${Math.round(width / 40)}px sans-serif`;
        ctx.fillText('Somewhere, slowly.', x + 32, y + 64);
      }
      return canvas.toDataURL(type, 0.9).split(',')[1];
    });
  }, { width, height, type, count });
  await page.close();
  return encoded.map(data => Buffer.from(data, 'base64'));
}
pageImages = await drawImages(pageSize, 'image/jpeg', 8);
coverImages = await drawImages(coverSize, 'image/webp', 16);


async function snapshot(cdp) {
  const {metrics} = await cdp.send('Performance.getMetrics');
  const values = Object.fromEntries(metrics.map(m => [m.name, m.value]));
  return { taskMs: values.TaskDuration * 1000, scriptMs: values.ScriptDuration * 1000, layoutMs: values.LayoutDuration * 1000, styleMs: values.RecalcStyleDuration * 1000, nodes: values.Nodes, heapBytes: values.JSHeapUsedSize };
}
const delta = (before, after) => Object.fromEntries(Object.keys(after).map(key=>[key, after[key] - before[key]]));
const percentile = (values, fraction) => [...values].sort((a,b)=>a-b)[Math.min(values.length-1, Math.floor(values.length*fraction))];
const samples = [];
try {
  for (let run = 0; run < runs; run++) {
    const context = await browser.newContext({viewport:{width:1440,height:900}});
    await context.addInitScript(installFixture, { pages: pageSize, covers: true });
    // Timed in the page: waiting from the automation side adds its own polling.
    await context.addInitScript(() => {
      new MutationObserver((_records, observer) => {
        const image = document.querySelector('main a[href^="/gallery/"] img');
        if (!image) return;
        observer.disconnect();
        const loaded = () => { window.__firstImageMs = performance.now(); };
        if (image.complete) loaded(); else image.addEventListener('load', loaded, { once: true });
      }).observe(document, { subtree: true, childList: true });
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await cdp.send('Performance.enable');
    if (cpuThrottle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuThrottle });
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.start');
    await page.goto(origin);
    await page.locator('main a[href^="/gallery/"] img').first().waitFor();
    await page.locator('main a[href^="/gallery/"] img').first().evaluate(img=>img.decode());
    const readyMs = await page.evaluate(()=>window.__firstImageMs);
    const cold = await snapshot(cdp);
    const resources = await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>new URL(r.name).pathname.endsWith('.js')).map(r=>({file:new URL(r.name).pathname, bytes:r.decodedBodySize})));
    const scrollBefore = await snapshot(cdp);
    const frames = await page.locator('main .overflow-y-auto').evaluate(async element => {
      const gaps = []; let previous = performance.now();
      for (let i=0;i<180;i++) {
        await new Promise(requestAnimationFrame);
        const now=performance.now(); gaps.push(now-previous); previous=now;
        element.scrollTop += 70;
      }
      return gaps;
    });
    const scroll = delta(scrollBefore, await snapshot(cdp));
    const cards = await page.locator('main a[href^="/gallery/"]').count();
    const listCalls = await page.evaluate(()=>window.__profileCalls.get_gallery_list ?? 0);
    // Direct reader startup is measured separately from home startup.
    await page.goto(`${origin}/read/1/fixture?source=download`);
    await page.getByRole('img', {name:'Page 1', exact:true}).waitFor();
    const readerReadyMs = await page.evaluate(()=>performance.now());
    await page.getByRole('img', {name:'Page 1', exact:true}).evaluate(img=>img.decode());
    await cdp.send('HeapProfiler.collectGarbage');
    const readerBefore = await snapshot(cdp);
    const turns = [];
    for (let index=1; index<=30; index++) {
      turns.push(await page.evaluate(async index => {
        const pageShown = () => [...document.querySelectorAll('main img[alt^="Page "]')].some(img => img.complete && img.naturalWidth > 0);
        const start = performance.now();
        let previous = start, blankMs = 0, longestFrameMs = 0;
        window.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
        for (;;) {
          await new Promise(requestAnimationFrame);
          const now = performance.now();
          longestFrameMs = Math.max(longestFrameMs, now - previous);
          // No loaded page in the document: the reader is showing nothing.
          if (!pageShown()) blankMs += now - previous;
          previous = now;
          const next = document.querySelector(`main img[alt="Page ${index+1}"]`);
          if (next?.complete && next.naturalWidth > 0) { await next.decode(); break; }
          if (now - start > 5000) throw new Error('Reader page did not render within 5 seconds');
        }
        await new Promise(requestAnimationFrame);
        return { ms: performance.now() - start, blankMs, longestFrameMs };
      },index));
      // A reading pace, however brisk, leaves the lookahead time to work.
      await page.waitForTimeout(150);
    }
    await page.getByRole('button',{name:'Toggle reading mode'}).click();
    await page.getByRole('img',{name:'Page 31',exact:true}).waitFor();
    const continuousImages = await page.getByRole('img').count();
    const continuousBefore = await snapshot(cdp);
    const continuousFrames = await page.locator('main [data-reader-zoom]').evaluate(async element => {
      const gaps = []; let previous = performance.now();
      for (let i=0;i<180;i++) {
        await new Promise(requestAnimationFrame);
        const now=performance.now(); gaps.push(now-previous); previous=now;
        element.scrollTop += 90;
      }
      return gaps;
    });
    const continuous = delta(continuousBefore, await snapshot(cdp));
    // Five-second window catches periodic reader work, if any.
    const idleBefore = await snapshot(cdp);
    const callsBefore = await page.evaluate(()=>({...window.__profileCalls}));
    await page.waitForTimeout(5200);
    const idle = delta(idleBefore, await snapshot(cdp));
    const callsAfter = await page.evaluate(()=>({...window.__profileCalls}));
    await cdp.send('HeapProfiler.collectGarbage');
    const readerAfter = await snapshot(cdp);
    const {profile} = await cdp.send('Profiler.stop');
    await writeFile(resolve(output, `run-${run+1}.cpuprofile`), JSON.stringify(profile));
    if(errors.length) throw new Error(errors.join('\n'));
    const sample = {readyMs,readerReadyMs,cold,jsBytes:resources.reduce((sum,r)=>sum+r.bytes,0),resources,scroll:{...scroll,frameP95Ms:percentile(frames,.95),framesOver50Ms:frames.filter(n=>n>50).length,cards,listCalls},reader:{turnP50Ms:percentile(turns.map(t=>t.ms),.5),turnP95Ms:percentile(turns.map(t=>t.ms),.95),turnBlankP95Ms:percentile(turns.map(t=>t.blankMs),.95),turnLongestFrameP95Ms:percentile(turns.map(t=>t.longestFrameMs),.95),continuousTaskMs:continuous.taskMs,continuousFrameP95Ms:percentile(continuousFrames,.95),continuousFramesOver50Ms:continuousFrames.filter(n=>n>50).length,retainedHeapDeltaBytes:readerAfter.heapBytes-readerBefore.heapBytes,continuousImages,idleTaskMs:idle.taskMs,idleMetadataCalls:(callsAfter.get_downloaded_gallery??0)-(callsBefore.get_downloaded_gallery??0)}};
    samples.push(sample);
    console.log(`Run ${run+1}: ready ${readyMs.toFixed(1)} ms, JS ${sample.jsBytes} bytes, scroll p95 ${sample.scroll.frameP95Ms.toFixed(1)} ms, turn p95 ${sample.reader.turnP95Ms.toFixed(1)} ms`);
    await context.close();
  }
  const summary = { environment:{os:platform(),arch:arch(),cpu:cpus()[0]?.model,chromium:browser.version(),viewport:'1440x900',runs,cpuThrottle,fixture:'deterministic IPC; no real network or native startup',covers:{...coverSize,format:'WebP'},readerPages:{...pageSize,format:'JPEG',averageBytes:Math.round(pageImages.reduce((sum,image)=>sum+image.length,0)/pageImages.length)}},medians:{readyMs:percentile(samples.map(s=>s.readyMs),.5),jsBytes:percentile(samples.map(s=>s.jsBytes),.5),coldTaskMs:percentile(samples.map(s=>s.cold.taskMs),.5),scrollTaskMs:percentile(samples.map(s=>s.scroll.taskMs),.5),scrollFrameP95Ms:percentile(samples.map(s=>s.scroll.frameP95Ms),.5),turnP50Ms:percentile(samples.map(s=>s.reader.turnP50Ms),.5),turnP95Ms:percentile(samples.map(s=>s.reader.turnP95Ms),.5),turnBlankP95Ms:percentile(samples.map(s=>s.reader.turnBlankP95Ms),.5),turnLongestFrameP95Ms:percentile(samples.map(s=>s.reader.turnLongestFrameP95Ms),.5),continuousFrameP95Ms:percentile(samples.map(s=>s.reader.continuousFrameP95Ms),.5),continuousFramesOver50Ms:percentile(samples.map(s=>s.reader.continuousFramesOver50Ms),.5),idleMetadataCalls:percentile(samples.map(s=>s.reader.idleMetadataCalls),.5)},samples};
  await writeFile(resolve(output,'summary.json'),JSON.stringify(summary,null,2));
  await writeFile(resolve(output,'bundle-profile.json'),await readFile(resolve(dist,'bundle-profile.json')));
  console.log(JSON.stringify(summary.medians,null,2));
} finally { await browser.close(); await new Promise(resolve=>server.close(resolve)); }
