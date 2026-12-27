// Draws the map-dot version of an icon from src/components/ui.tsx. Usage: node tools/map-icon.js fuel [names...]
// Then add it to src/components/mapIcons.ts and the MarkIcon type in src/components/marks.ts.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');const R=path.join(__dirname,'..');
const src=fs.readFileSync(R+'/src/components/ui.tsx','utf8');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:64,height:64}});
for(const n of process.argv.slice(2)){const d=src.match(new RegExp(`^  ${n}: '([^']+)'`,'m'));if(!d)throw Error('no icon named '+n);
 for(const [k,c] of [['dark','#12242c'],['light','#fbfcfb']]){await p.setContent(`<style>*{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${d[1]}"/></svg>`);await p.screenshot({path:`${process.env.OUT||R+'/assets/map'}/${n}-${k}@4x.png`,omitBackground:true})}}
await b.close()})();
