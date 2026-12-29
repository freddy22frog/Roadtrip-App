const{check,all}=require('./common');
check(async({open,pick,trip,edit,snap,txt,over,ok})=>{
const run=async(dark,tag)=>{const p=await open({w:360,h:740,dark});await trip(p);const B=(n,o)=>p.getByRole('button',{name:n,...o});
 await p.locator('a[href="/settings"]').click();await p.waitForTimeout(600);await snap(p,'60-settings'+tag);ok('menu fits',await over(p));ok('version shown',/Road Trip version \d+\.\d+\.\d+ \(build \d+\)/.test(await txt(p)));
 for(const[r,n,want]of[[/^Gas brands/,'gas',/Costco/],[/^Travelers/,'trav',/Children/],[/^Display/,'disp',/Match phone/],[/^Google, traffic and gas/,'keys',/Traffic: TomTom/],[/^Backup/,'back',/No backup made yet/],[/^Risk colors/,'col',/Unknown, no complete/],[/^Data sources/,'about',/Your location is used only/],[/^Test conn/,'test',/Test free/],[/^Vehicle(?!.*Gas stops)/,'veh',/Add a vehicle/]]){
  await B(r).first().click();await p.waitForTimeout(500);ok(n,want.test(await txt(p))&&await over(p));await snap(p,'61-'+n+tag);
  if(n==='gas'){await p.getByRole('switch',{name:'Costco'}).click();await p.getByRole('switch',{name:'Flying J',exact:true}).click()}
  if(n==='trav')await B('More children').click();
  await B('Back',{exact:true}).last().click();await p.waitForTimeout(400)}
 let x=await txt(p);ok('menu shows choices',/Favorites: Flying J. Memberships: Costco/.test(x)&&/2 adults, 1 child/.test(x));
 await p.reload();await p.waitForTimeout(3000);x=await txt(p);ok('kept after restart',/Favorites: Flying J. Memberships: Costco/.test(x));
 await p.locator('a[href="/"]').click();await p.waitForTimeout(1500);await p.locator('a[href="/explore"]').click();await p.waitForTimeout(9000);await B(/^Filters:/).click();await p.waitForTimeout(300);await p.getByRole('switch',{name:'Favorite brands only'}).click();await B('Done').click();await p.waitForTimeout(500);x=await txt(p);ok('Explore uses it',/favorites only/.test(x)&&/Flying J/.test(x)&&!/No favorite/.test(x));
 await p.locator('a[href="/trips"]').click();await p.waitForTimeout(500);await snap(p,'62-trips'+tag);ok('errors '+p.errs,!p.errs.length)};
await all(ok,[run(false,''),run(true,'-n')]);
});
