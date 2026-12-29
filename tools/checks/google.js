const{check,all}=require('./common');
// A made-up key and made-up Google answers. No Google content is real here.
const key=p=>p.evaluate(()=>localStorage.setItem('key.google','test-key'));
check(async({open,trip,txt,snap,ok})=>{await all(ok,[
(async()=>{const p=await open();await trip(p);await p.waitForTimeout(1000);await key(p);await p.reload();await p.waitForTimeout(5000);
 const x=await txt(p);await snap(p,'95-google');ok('traffic delay shown',/Traffic delay\s+\+15 min/.test(x));
 const g=p.google[0];ok('sends the app headers',!!g&&g.headers['x-android-package']==='app.roadtrip.weather'&&/^[0-9A-F]{40}$/.test(g.headers['x-android-cert']));
 ok('one traffic request',p.google.filter(r=>/computeRoutes/.test(r.url)).length===1);ok('no page errors '+p.errs,!p.errs.length)})(),
(async()=>{const p=await open();await key(p);await p.getByRole('button',{name:'Choose start',exact:true}).last().click();await p.getByPlaceholder(/Address, city/).fill('diner');await p.waitForTimeout(1500);await snap(p,'96-suggest');ok('Google suggestions',/Made-up Diner/.test(await txt(p)));
 await p.getByRole('button',{name:/Made-up Diner/}).click();await p.waitForTimeout(1500);const x=await txt(p);ok('named by what was typed, not by Google',/Diner, Casper/.test(x)&&!/Made-up/.test(x));ok('no page errors '+p.errs,!p.errs.length)})(),
])});
