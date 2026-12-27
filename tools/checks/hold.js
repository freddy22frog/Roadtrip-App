const{check}=require('./common');
check(async({open,trip,snap,txt,over,ok})=>{const p=await open({w:360,h:740});await trip(p);const B=(n,o)=>p.getByRole('button',{name:n,...o});
 const hold=async()=>{await p.evaluate(()=>window.testMap.jumpTo({center:[-104.818,41.135],zoom:13}));await p.waitForTimeout(800);const at=await p.evaluate(()=>{const m=window.testMap,c=m.getCanvas().getBoundingClientRect(),q=m.project([-104.818,41.135]);return[q.x+c.left,q.y+c.top]});await p.mouse.click(at[0],at[1],{button:'right'});await p.waitForTimeout(1200)};
 const marks=()=>p.evaluate(()=>window.testMap.queryRenderedFeatures({layers:['marks-dot','chosen-dot']}).length);
 await hold();let x=await txt(p);await snap(p,'90-hold');ok('menu opens',await p.getByLabel('Search around the spot').count()===1&&await B('Add stop here').count()===1&&await B('Check rates here').count()===1);ok('spot marked',await p.getByLabel('Held spot').count()===1);ok('fits',await over(p));
 const n=p.op;await B('Stay',{exact:true}).click();await p.waitForTimeout(3000);x=await txt(p);await snap(p,'91-stay');ok('one search: '+(p.op-n),p.op-n===1);ok('answered',/ mi\b/.test(x)&&/Search Google Maps here/.test(x));
 ok('results on the map '+await marks(),await marks()>0);
 // slide the list out of the way, and the results stay on the map
 const bar=p.getByRole('slider',{name:'Spot panel height'}),b=await bar.boundingBox();await p.mouse.move(180,b.y+16);await p.mouse.down();await p.mouse.move(180,900,{steps:8});await p.mouse.up();await p.waitForTimeout(1200);
 const low=(await bar.boundingBox()).y;await snap(p,'92-low');ok('list slid down '+Math.round(low),low>500);ok('still on the map',await marks()>0);
 await bar.click();await p.waitForTimeout(600);
 await B(/, \d+\.\d mi$/).first().click();await p.waitForTimeout(1200);await snap(p,'93-picked');ok('rates and add',await B('Check rates',{exact:true}).count()===1&&await B('Add stop',{exact:true}).count()===1);
 await B('Check rates',{exact:true}).click();await p.waitForTimeout(700);x=await txt(p);await snap(p,'94-rates');ok('rate links',/Airbnb/.test(x)&&/Google Hotels/.test(x));await B('Close',{exact:true}).last().click();await p.waitForTimeout(700);
 await B('Add stop',{exact:true}).click();await p.waitForTimeout(4000);x=await txt(p);await snap(p,'95-added');ok('stop added',/1 stop/.test(x)&&await B('Close spot').count()===0);
 // the header drags the panel too, and its close button still closes
 await hold();const hb=await p.getByRole('heading',{name:/^Near/}).boundingBox(),y0=(await p.getByRole('slider',{name:'Spot panel height'}).boundingBox()).y;await p.mouse.move(hb.x+20,hb.y+10);await p.mouse.down();await p.mouse.move(hb.x+20,700,{steps:8});await p.mouse.up();await p.waitForTimeout(700);const y1=(await p.getByRole('slider',{name:'Spot panel height'}).boundingBox()).y;await snap(p,'95b-head');ok('header drags',y1>y0+80);await B('Close spot').click();await p.waitForTimeout(600);ok('close still works',await B('Close spot').count()===0);
 // choose on map, from the stop search
 await B(/Edit trip$/).click();await p.waitForTimeout(400);await B(/^To: /).click();await p.waitForTimeout(400);await B('Choose on map').click();await p.waitForTimeout(3000);x=await txt(p);await snap(p,'96-pick');ok('pick map names the spot',/Pin near |Dropped pin/.test(x));
 await B('Use this spot').click();await p.waitForTimeout(5000);x=await txt(p);await snap(p,'97-picked-dest');ok('destination set',/to Pin near |to Dropped pin/.test(x));
 // and on Explore
 await p.locator('a[href="/explore"]').click();await p.waitForTimeout(5000);await p.mouse.click(180,100,{button:'right'});await p.waitForTimeout(1200);await snap(p,'98-explore');ok('explore spot panel',await p.getByRole('slider',{name:'Spot panel height'}).count()===1);
 await B('Close spot').click();await p.waitForTimeout(600);ok('explore list back',await p.getByRole('slider',{name:'List panel height'}).isVisible());
 ok('no page errors '+p.errs,!p.errs.length)});
