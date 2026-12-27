const{check,all}=require('./common');
check(async({open,pick,trip,edit,snap,txt,over,ok})=>{
const M=p=>p.evaluate(()=>{const c=window.testMap.getCenter(),r=window.testMap.getContainer().getBoundingClientRect();return{z:window.testMap.getZoom(),x:c.lng,y:c.lat,h:r.height}});
const same=(a,b)=>Math.abs(a.z-b.z)<.02&&Math.abs(a.x-b.x)<.03;
const drag=async(p,y)=>{await p.mouse.move(150,y);await p.mouse.down();await p.mouse.move(190,y+20,{steps:5});await p.mouse.up();await p.mouse.move(150,y);await p.mouse.wheel(0,-300);await p.waitForTimeout(1200)};
const tapDot=async p=>{const pt=await p.evaluate(()=>{const m=window.testMap,r=m.getContainer().getBoundingClientRect();const f=m.queryRenderedFeatures({layers:['marks-dot']}).filter(f=>f.properties.key).map(f=>m.project(f.geometry.coordinates)).find(q=>q.y>90&&q.y<r.height-60&&q.x>20&&q.x<r.width-80);return f&&[f.x+r.left,f.y+r.top]});if(!pt)return false;await p.mouse.click(...pt);await p.waitForTimeout(1200);return true};

const run=async()=>{const p=await open({w:360,h:740});const B=(n,o)=>p.getByRole('button',{name:n,...o});await B('Choose start').last().click();await pick(p,'Denver');await p.waitForTimeout(400);await B(/Cancel|Close|Back/).last().click();await p.waitForTimeout(300);ok('card open without destination',await B(/^To/).count()===1&&await B(/Edit trip$/).count()===0);
 await B(/^To/).click();await pick(p,'Salt Lake');await p.getByText('Along the way').waitFor();await p.waitForTimeout(2500);ok('folds',await B(/Edit trip$/).count()===1);
 await B('Save',{exact:true}).click();await p.waitForTimeout(300);await B('Save',{exact:true}).last().click();await p.waitForTimeout(500);
 await B('Send to Maps/Waze').click();await p.waitForTimeout(300);await snap(p,'78-send');await B('Close').last().click();
 await edit(p);p.dead=1;await B('Stops: Add a stop').click();await pick2(p,'Rock Springs');await p.waitForTimeout(3000);await snap(p,'79-fail');ok('failed route keeps card open',await B(/^To/).count()===1&&/Try again/.test(await txt(p)));
 p.dead=0;await B('Try again').first().click();await p.waitForTimeout(4000);ok('folds after retry, stop counted',await B(/1 stop. Edit trip$/).count()===1);await snap(p,'80-stop');
 await p.locator('a[href="/trips"]').click();await p.waitForTimeout(400);await B(/^Open Denver/).first().click();await p.waitForTimeout(2500);ok('saved trip opens folded',await B(/Edit trip$/).count()===1);ok('errors '+p.errs,!p.errs.length)};
const pick2=async(p,q)=>{p.dead=0;await p.getByPlaceholder(/Address, city/).fill(q);const b=p.getByRole('button',{name:new RegExp('^'+q)}).last();await b.waitFor();p.dead=1;await b.click()};
await all(ok,[run()]);
});
