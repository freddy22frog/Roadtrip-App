const{check,all}=require('./common');
check(async({open,pick,trip,edit,snap,txt,over,ok})=>{
const M=p=>p.evaluate(()=>{const c=window.testMap.getCenter(),r=window.testMap.getContainer().getBoundingClientRect();return{z:window.testMap.getZoom(),x:c.lng,y:c.lat,h:r.height}});
const same=(a,b)=>Math.abs(a.z-b.z)<.02&&Math.abs(a.x-b.x)<.03;
const drag=async(p,y)=>{await p.mouse.move(150,y);await p.mouse.down();await p.mouse.move(190,y+20,{steps:5});await p.mouse.up();await p.mouse.move(150,y);await p.mouse.wheel(0,-300);await p.waitForTimeout(1200)};
const tapDot=async p=>{const pt=await p.evaluate(()=>{const m=window.testMap,r=m.getContainer().getBoundingClientRect();const f=m.queryRenderedFeatures({layers:['marks-dot']}).filter(f=>f.properties.key).map(f=>m.project(f.geometry.coordinates)).find(q=>q.y>90&&q.y<r.height-60&&q.x>20&&q.x<r.width-80);return f&&[f.x+r.left,f.y+r.top]});if(!pt)return false;await p.mouse.click(...pt);await p.waitForTimeout(1200);return true};
const run=async(dark,tag)=>{const p=await open({w:360,h:740,dark});const B=(n,o)=>p.getByRole('button',{name:n,...o});const bar=()=>B(/Edit trip$/);
 ok('no full button without a route',await B('Full map').count()===0);await trip(p);ok('folded after route',await bar().count()===1&&await B(/^From/).count()===0);await snap(p,'70-bar'+tag);
 const one=await B('Send to Maps/Waze').boundingBox(),two=await B('Change departure').boundingBox();ok('buttons one line, same row '+one.height+' '+two.height,one.height<56&&two.height<56&&one.y===two.y);
 await bar().click();await p.waitForTimeout(400);await snap(p,'71-card'+tag);ok('opens',await B(/^From/).count()===1);await B('Hide trip details').click();ok('arrow folds',await bar().count()===1);
 await bar().click();await p.waitForTimeout(300);await p.mouse.click(60,265);await p.waitForTimeout(500);ok('map tap folds',await bar().count()===1);if(await B('Whole route').count())await B('Whole route').click();
 await bar().click();await B('Swap start and destination').click();await p.waitForTimeout(2500);ok('folds after new route',await B(/^Salt Lake City to Denver/).count()===1);
 await B('Full map').click();await p.waitForTimeout(800);await snap(p,'72-tripfull'+tag);const m0=await M(p);let x=await txt(p);ok('one line summary',/Arrive (\w+ )?\d+:\d\d [AP]M/.test(x)&&!/Along the way/.test(x));ok('fits',await over(p));
 await drag(p,350);const m1=await M(p);ok('map moved',!same(m0,m1));await B('Smaller map').click();await p.waitForTimeout(700);ok('zoom kept',same(m1,await M(p)));await B('Full map').click();await p.waitForTimeout(400);ok('zoom kept again',same(m1,await M(p)));await B(/Show trip$/).click();await p.waitForTimeout(300);ok('line brings panel back',/Send to Maps/.test(await txt(p)));
 await bar().click();await B('Swap start and destination').click();await p.waitForTimeout(2500);ok('new route reframed',!same(m1,await M(p)));
 ok('errors '+p.errs,!p.errs.length)};
await all(ok,[run(!!process.env.DARK,process.env.DARK?'-n':'')]);
});
