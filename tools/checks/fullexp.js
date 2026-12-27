const{check,all}=require('./common');
check(async({open,pick,trip,edit,snap,txt,over,ok,bar,full,bigger})=>{
const PT=async p=>(await p.getByRole('slider',{name:'List panel height'}).boundingBox()).y;
const M=p=>p.evaluate(()=>{const c=window.testMap.getCenter(),r=window.testMap.getContainer().getBoundingClientRect();return{z:window.testMap.getZoom(),x:c.lng,y:c.lat,h:r.height}});
const same=(a,b)=>Math.abs(a.z-b.z)<.02&&Math.abs(a.x-b.x)<.03;
const drag=async(p,y)=>{await p.mouse.move(150,y);await p.mouse.down();await p.mouse.move(190,y+20,{steps:5});await p.mouse.up();await p.mouse.move(150,y);await p.mouse.wheel(0,-300);await p.waitForTimeout(1200)};
const tapDot=async p=>{const floor=await PT(p);const pt=await p.evaluate(floor=>{const m=window.testMap,r=m.getContainer().getBoundingClientRect();const f=m.queryRenderedFeatures({layers:['marks-dot']}).filter(f=>f.properties.key).map(f=>m.project(f.geometry.coordinates)).find(q=>q.y>90&&q.y+r.top<floor-20&&q.x>20&&q.x<r.width-80);return f&&[f.x+r.left,f.y+r.top]},floor);if(!pt)return false;await p.mouse.click(...pt);await p.waitForTimeout(1200);return true};
const run=async(dark,tag)=>{const p=await open({w:360,h:740,dark});const B=(n,o)=>p.getByRole('button',{name:n,...o});const bar=()=>B(/Edit trip$/);
 ok('no full button without a route',await bar(p).count()===0);await trip(p);ok('folded after route',await bar().count()===1&&await B(/^From/).count()===0);await snap(p,'70-bar'+tag);
 const one=await B('Send to Maps/Waze').boundingBox(),two=await B('Change departure').boundingBox();ok('buttons one line, same row '+one.height+' '+two.height,one.height<56&&two.height<56&&one.y===two.y);
 await p.locator('a[href="/explore"]').click();await p.waitForTimeout(9000);const list=p.locator('div').filter({has:p.getByText('stations ahead')});const top=()=>p.evaluate(()=>Math.max(...[...document.querySelectorAll('div')].filter(e=>e.scrollHeight>e.clientHeight+500&&/auto|scroll/.test(getComputedStyle(e).overflowY)).map(e=>e.scrollTop)));
 await p.mouse.move(180,500);await p.mouse.wheel(0,900);await p.waitForTimeout(700);const y0=await top(),h0=await PT(p);await snap(p,'73-list'+tag);await full(p);await p.waitForTimeout(900);await snap(p,'74-full'+tag);const h1=await PT(p);ok('map grows '+h0+' to '+h1,h1>h0*2.3);ok('tabs and potty stay',await B('Potty Break').isVisible()&&await p.getByRole('tab',{name:'Stay'}).isVisible());
 await bigger(p);await p.waitForTimeout(700);ok('list where it was '+y0+' '+await top(),y0>500&&Math.abs(await top()-y0)<3);await full(p);await p.waitForTimeout(500);
 for(const n of['Fuel','Rest Areas','Stay']){await p.getByRole('tab',{name:n}).click();await p.waitForTimeout(2500);if(n==='Stay'){await B(/^Stay near .*Change town$/).first().click();await p.waitForTimeout(400);await B(/^Cheyenne/).click();await p.waitForTimeout(2000);await snap(p,'77-town'+tag);ok('town changed on full map',await B(/^Stay near Cheyenne\. \d+ places/).count()===1)}let hit=await tapDot(p);for(let i=0;i<4&&!(await B('Close selected place').count());i++){await p.evaluate(()=>{const m=window.testMap;const f=m.queryRenderedFeatures({layers:['marks-dot']})[0];if(f)m.jumpTo({center:f.geometry.coordinates,zoom:m.getZoom()+2})});await p.waitForTimeout(800);hit=await tapDot(p)}
  ok(n+' card on full map',await B('Close selected place').count()===1&&await bar(p).count()===1);await snap(p,'75-'+n.slice(0,4)+tag);
  const g=await p.evaluate(()=>{const m=window.testMap,f=m.queryRenderedFeatures({layers:['chosen-dot']})[0];return f?m.project(f.geometry.coordinates).y:null}),c=await B('Close selected place').boundingBox();ok(n+' dot not under card '+Math.round(g)+' '+Math.round(c.y),g!==null&&g<c.y-10);
  const a=await M(p);if(n!=='Stay'){await B('Close selected place').click();await p.waitForTimeout(500);ok(n+' close keeps place',same(a,await M(p)))}
  else{await bigger(p);await p.waitForTimeout(700);ok('card kept in list',await B('Close selected place').isVisible());await full(p)}
  ok('fits',await over(p))}
 await p.getByRole('tab',{name:'Fuel'}).click();await p.waitForTimeout(1500);ok('back to whole route',(await M(p)).z<8);await p.evaluate(()=>window.testMap.jumpTo({center:[-104.98,40.4],zoom:11}));await p.waitForTimeout(800);if(await tapDot(p)&&await B('Add stop').count()){await B('Add stop').click();await p.waitForTimeout(4000);ok('added from full map',/added\. You now arrive/.test(await txt(p)));await snap(p,'76-added'+tag)}else ok('dot to add',false);
 ok('errors '+p.errs,!p.errs.length)};
await all(ok,[run(!!process.env.DARK,process.env.DARK?'-n':'')]);
});
