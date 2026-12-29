const{check}=require('./common');
// A made-up key and made-up Google answers. No Google content is real here.
check(async({open,trip,txt,snap,ok})=>{const p=await open();await p.evaluate(()=>localStorage.setItem('key.google','test-key'));
 await trip(p);await p.waitForTimeout(1500);const x=await txt(p);await snap(p,'95-google');ok('traffic delay shown',/Traffic delay\s+\+15 min/.test(x));
 const g=p.google[0];ok('sends the app headers',!!g&&g.headers['x-android-package']==='app.roadtrip.weather'&&/^[0-9A-F]{40}$/.test(g.headers['x-android-cert']));
 ok('one traffic request',p.google.filter(r=>/computeRoutes/.test(r.url)).length===1);ok('no page errors '+p.errs,!p.errs.length)});
