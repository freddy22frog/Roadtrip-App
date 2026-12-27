const{check}=require('./common');
check(async({open,trip,snap,txt,over,ok})=>{const p=await open({w:360,h:740});await trip(p);const B=(n,o)=>p.getByRole('button',{name:n,...o});
 await p.mouse.click(180,250,{button:'right'});await p.waitForTimeout(800);let x=await txt(p);await snap(p,'90-hold');ok('menu opens',/Search around here/.test(x)&&await B('Add stop here').count()===1);ok('fits',await over(p));
 const n=p.op;await B('Gas',{exact:true}).click();await p.waitForTimeout(2500);x=await txt(p);await snap(p,'91-gas');ok('one search: '+(p.op-n),p.op-n===1);ok('answered',/(mi away|None are listed)/.test(x)&&/Search Google Maps here/.test(x));
 await B('Add stop here').click();await p.waitForTimeout(4000);x=await txt(p);await snap(p,'92-added');ok('stop added',/1 stop/.test(x));
 ok('no page errors '+p.errs,!p.errs.length)});
