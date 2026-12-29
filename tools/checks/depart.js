const{check}=require('./common');
check(async({open,trip,snap,txt,over,ok,bar})=>{const p=await open({w:360,h:740,hour:8});await trip(p);const B=(n,o)=>p.getByRole('button',{name:n,...o});
 await B('Change departure').click();await p.waitForTimeout(900);let x=await txt(p);await snap(p,'80-depart');
 const slider=p.getByRole('slider',{name:'Departure time'});ok('slider shows',await slider.count()===1);ok('summary and best',/Arrive .*\d:\d\d [AP]M/.test(x)&&/Best time: /.test(x));ok('button on screen',(await B('Set departure').boundingBox()).y<700);ok('fits',await over(p));
 const time=()=>slider.getAttribute('aria-valuetext');const a=await time(),b=await slider.boundingBox();
 await p.mouse.move(b.x+5,b.y+b.height/2);await p.mouse.down();await p.mouse.move(b.x+b.width*.6,b.y+b.height/2,{steps:8});await p.mouse.up();await p.waitForTimeout(500);const c=await time();await snap(p,'81-dragged');ok('drag changes the time '+a+' > '+c,!!c&&c!==a);
 if(await B('Use it').count()){await B('Use it').click();await p.waitForTimeout(500)}x=await txt(p);ok('best chosen',/Chosen/.test(x));const best=await time();
 await B('Set departure').click();await p.waitForTimeout(2500);x=await txt(p);ok('trip leaves then '+best,x.includes(best));
 // the next day has the whole day to choose from
 await B('Change departure').click();await p.waitForTimeout(500);await p.getByText(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/).first().click();await p.waitForTimeout(900);x=await txt(p);await snap(p,'82-next');ok('next day covered',/Best time: /.test(x)&&!/doesn.t cover/.test(x)&&/12:00 AM/.test(x));
 await B('Close').last().click();await p.waitForTimeout(500);await bar(p).click();await p.waitForTimeout(600);await p.getByText('Along the way').evaluate(e=>e.scrollIntoView({block:'end'}));await p.waitForTimeout(400);x=await txt(p);await snap(p,'83-fuel');ok('gas stops and cost',/Gas stops\s+About 1/.test(x)&&/Fuel cost\s+Add a price/.test(x));
 ok('no page errors '+p.errs,!p.errs.length)});
