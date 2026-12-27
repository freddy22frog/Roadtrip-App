const{check,all}=require('./common');
check(async({open,pick,trip,edit,snap,txt,over,ok})=>{
const run=async(dark,tag)=>{const p=await open({w:360,h:740,dark});const B=(n,o)=>p.getByRole('button',{name:n,...o});const c=p.context();
 await B('Choose start',{exact:true}).last().click();await p.waitForTimeout(500);await snap(p,'80-start'+tag);await B('Use my location').click();await p.waitForTimeout(1500);ok(tag+' denied explained',/Location (was not allowed|is turned off for this app)|couldn't be found/.test(await txt(p)));await snap(p,'81-denied'+tag);
 await c.grantPermissions(['geolocation']);await c.setGeolocation({latitude:40.4,longitude:-104.99});await B('Use my location').click();await p.waitForTimeout(1500);let x=await txt(p);ok(tag+' moves on to destination',/Destination/.test(x)&&!(await B('Use my location').count()));await B('Close').click();await p.waitForTimeout(300);
 await edit(p);ok(tag+' start set',await B(/^From: Near Loveland, Colorado/).count()===1);
 await edit(p);await B(/^Stops: Add a stop/).click();await pick(p,'Rock Springs');await p.waitForTimeout(400);ok(tag+' stop before destination',await B(/^Stops: Rock Springs/).count()===1);await snap(p,'82-stop'+tag);
 await edit(p);await B(/^To:/).click();await pick(p,'Salt Lake');await p.getByText('Along the way').waitFor({timeout:20000});await p.waitForTimeout(2500);x=await txt(p);await snap(p,'83-route'+tag);ok(tag+' fits',await over(p));
 const b=await B('Send to Maps/Waze').boundingBox();ok(tag+' start trip visible',b&&b.y+b.height<691);
 await edit(p);await B(/^Stops: Rock/).click();await p.waitForTimeout(500);await B('Add a stop').last().click();await pick(p,'Laramie');await p.waitForTimeout(300);await B('Done').click();await p.waitForTimeout(3000);await edit(p);x=await txt(p);ok(tag+' second stop sorted in',await B(/^Stops: Laramie, Rock Springs/).count()===1);await snap(p,'84-two'+tag);
 await p.locator('a[href="/explore"]').click();await p.waitForTimeout(1500);x=await txt(p);ok(tag+' capitals',/Rest Areas/.test(x)&&/Potty Break/.test(x)&&!/Rest areas|Potty break/.test(x));ok(tag+' no page errors '+p.errs,!p.errs.length)};
await all(ok,[run(false,''),run(true,'-night')]);
});
