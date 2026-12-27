const{check}=require('./common');
check(async({open,trip,txt,over,ok})=>{
const p=await open({w:360,h:740,first:true}),B=(n,o)=>p.getByRole('button',{name:n,...o}),next=async()=>{await B('Next',{exact:true}).click();await p.waitForTimeout(250)},shot=n=>p.screenshot({path:`${process.env.OUT}/app-9${n}.png`});
await p.waitForTimeout(1500);ok('shown on first launch',/Weather when you get there/.test(await txt(p)));await shot('0-slide');ok('no Back on the first',!await B('Back',{exact:true}).count());
await next();await shot('1-slide');await next();await shot('2-slide');await next();
await B('Pickup',{exact:true}).click();await B('Diesel',{exact:true}).click();await p.getByLabel('Tank, gallons').fill('28');await p.getByLabel('Miles per gallon, highway').fill('19');ok('range',/28 gal × 19 MPG = about 532 mi/.test(await txt(p)));ok('fits',await over(p));await shot('3-vehicle');await next();
await p.getByRole('switch',{name:'Costco'}).click();await p.getByRole('switch',{name:'Walmart+'}).click();await shot('4-clubs');await next();
ok('member stops preselected',await B('Costco').getAttribute('aria-selected')!=='false'&&await B('Murphy USA').count()===1);await B("Love's",{exact:true}).click();await B('Pilot / Flying J').click();await shot('5-stops');await next();
await B('4 hours').click();await p.getByRole('radio',{name:'Daytime'}).click();await shot('6-drive');await next();
let x=await txt(p);ok('summary',/Pickup[\s\S]*Diesel, about 532 mi[\s\S]*Costco, Walmart\+[\s\S]*Costco[\s\S]*Murphy USA[\s\S]*4 hours[\s\S]*Daytime/.test(x));await shot('7-summary');
await B('Start Planning').click();await p.waitForTimeout(800);ok('lands on Trip',/Choose start/.test(await txt(p)));
await p.reload();await p.waitForTimeout(3000);ok('only once',!/Weather when you get there/.test(await txt(p))&&/Choose start/.test(await txt(p)));
const got=await p.evaluate(()=>[JSON.parse(localStorage.vehicles),JSON.parse(localStorage.explore)]);ok('saved '+JSON.stringify(got[1]),got[0][0].tank===28&&got[0][0].fuel==='diesel'&&got[1].stars.join()==="Love's,Pilot,Flying J,Costco,Murphy USA"&&got[1].preferMembers&&got[1].members.join()==='Costco'&&got[1].rewards.join()==='Walmart+'&&got[1].maxDriveHours===4&&got[1].driveTime==='day');
await trip(p);x=await txt(p);ok('overnight suggested',/Plan (a night|about \d nights) on the road/.test(x));await p.getByText(/on the road$/).scrollIntoViewIfNeeded();await shot('8-night');
await p.locator('a[href="/settings"]').click();await p.waitForTimeout(600);await B('Replay setup').click().catch(async()=>B(/^Replay setup/).click());await p.waitForTimeout(600);ok('replay opens',/Weather when you get there/.test(await txt(p)));
await B('Skip for now').click();await p.waitForTimeout(300);x=await txt(p);ok('replay keeps answers',/Diesel, about 532 mi[\s\S]*Love's[\s\S]*4 hours/.test(x));await B('Start Planning').click();await p.waitForTimeout(800);ok('back to Trip',/Along the way/.test(await txt(p)));
const q=await open({first:true});await q.waitForTimeout(1500);await q.getByRole('button',{name:'Skip for now'}).click();await q.getByRole('button',{name:'Start Planning'}).click();await q.waitForTimeout(800);await q.reload();await q.waitForTimeout(3000);ok('skip is remembered',/Choose start/.test(await txt(q))&&!/Weather when you get there/.test(await txt(q)));
ok('no page errors '+p.errs+q.errs,!p.errs.length&&!q.errs.length)});
