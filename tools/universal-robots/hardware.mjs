import {readFileSync} from 'node:fs';
import {h,kicker,dl,intro,section,jumpbar,note,fine,table,tile,cards,rows,search,go,jump,project,byId,refs,ref,lines,download,picture,split} from './kit.mjs';
export const arms=JSON.parse(readFileSync(new URL('models.json',import.meta.url),'utf8'));
const modelRow=a=>[`<strong>${h(a.model)}</strong><br>${h(a.controller)}`,a.kg,a.extendedKg??'See manual',a.reachMm??'850 / 920',a.repeatMm==null?'Check source':'±'+a.repeatMm,h(a.note)+refs(...a.refs.map((k,i)=>[k,i===0?'Specification':i===1?'Cross-check':'Reference '+(i+1)]))];
const specs=(group)=>table(['Arm · context','Rated kg','Conditional kg','Reach mm','Repeat mm','Buyer’s check and sources'],arms.filter(a=>a.controller===group).map(modelRow),group==='Earlier'?'Earlier specifications. Match them to the delivered system.':group+' listings in the global catalogue','ur-specs');
const screening=`<div class="ur-panel" data-screen>
 <div class="ir-fields">
 ${[['part','Parts carried at once · kg'],['tool','Tool, fingers and adapters · kg'],['reach','Required nominal reach · mm']].map(([name,label])=>`<label>${label}<input type="number" min="0" max="${name==='reach'?10000:500}" step="any" name="${name}" inputmode="decimal" required></label>`).join('')}
 </div><div class="ir-actions"><button type="button" class="ir-btn" data-compare>Check figures</button><button type="button" class="ir-btn" data-clear>Clear</button></div>
 <div role="status" data-candidates></div></div>`;
export function models(){
 return intro('Robot arms / Product history','Which arm fits the job?','A name on a case study is a starting point. For an installed arm, request the serial number, controller, teach pendant, software build and the drawing used to check the machine opening.')+
 jumpbar([['history','The first sale'],['earlier','UR5 and UR5e'],['catalogue','CB5 and CB7'],['differences','Conflicting figures'],['load','Check a load'],['control','Software']])+
 section('history','What changed after the first UR5?','The life of a robot can include a second owner, a new machine or an exchange. Even the first sale has more than one arm in its history.',
 split(picture('photo1'),dl(lines([
 ['December 2008 · Denmark','Both parties date the first sale to this month and call the arm UR5 in retrospect. The original order and nameplate are unavailable here. A plastics order for the wind industry motivated the purchase. They share anniversary text. '+project('linatex','Trace the work at the turning centre.'),'lin','first','linur'],
 ['2011 · A replacement','The chief executive describes exchanging the arm for a second-generation UR5 associated with 2011. The source reports 12 to 14 hours a day for that replacement at the time of the account. It gives no basis to call it an e-Series or to assume either unit is still there.','replacement'],
 ['2012 to 2018 · More tasks','UR dates the launch of the larger UR10 to 2012 and the tabletop UR3 to 2015. Teradyne bought UR in 2015. UR+ followed in 2016, Academy in 2017 and the e-Series in June 2018.','first','ter15'],
 ['2022 to 2026 · More combinations','UR dates the redesigned UR Series to 2022. On 14 September 2026 it announced Gen 7, including g-Series arms, CB7 Core, the TP7 Core pendant and PolyScope X. Check ship date, accessories and local support separately.','swfaq','glaunch']
 ])))+
 note('How many are working today?',`UR says it has sold over 100,000 cobots worldwide and also uses deployment language. Teradyne has a page stating over 75,000 sold. Both are cumulative lower bounds across products. Neither identifies active serials, unique customers, annual volumes or the installed UR5 population. Replacements and moves make those separate questions. ${ref('uroot','UR homepage')} · ${ref('telf','Teradyne overview')}`))+
 section('earlier','The UR5 and UR5e have different specifications','The two sheets below give the same nominal load and reach. They differ in repeatability. A UR5 and a UR5e working at the same plant would still need separate maintenance records.',
 specs('Earlier')+fine('Repeatability describes how closely the arm returns to a pose. It cannot establish the dimensional accuracy of the finished part. The published load covers the tool and the material it carries. '+ref('uweight','Payload guidance'))+
 note('For used equipment',`Ask the original supplier to match the serial to the service status and manuals. UR’s CB2 notice ended parts sales, service and support on 30 June 2022. This date applies to CB2. ${ref('ucb','Product alert')} · ${ref('usn','Identifying the unit')}`))+
 section('catalogue','Read the controller as well as the arm','These 17 rows describe nine CB5 and eight CB7 listings. An arm may appear with more than one controller. The table preserves published combinations without inferring local inventory or a new mechanical design.',
 specs('CB5')+specs('CB7')+fine('Blank conditional data are shown as “See manual”. No extended rating is assumed. The sources use different generations and measurement conventions. '+ref('arms','Manufacturer catalogue')+' · '+download('models.csv','Download the 22 specification records')))+
 section('differences','Three checks before freezing the layout','Resolve these in the drawing and order acknowledgment. An old post or a family name is insufficient.',
 dl(lines([
  ['UR5e, UR7e and the 850 / 920 mm question','The CB5 listing and SW 5.25.1 manual say 850 mm for UR7e. The PDF says 920 mm. UR explains that reach naming changed with the measurement method. Do not book an extra 70 mm of machine access. Check the reference points, tool centre and actual path.','o-ur7e-cb5','s7manual','ur7epdf','swfaq'],
  ['UR3e-540 and the inch conversion','The CB7 page couples 540 mm with 19.7 in. The PDF gives 21.3 in, consistent with 540 ÷ 25.4. Use the signed dimensional drawing for clearances.','o-ur3e-540','ur3eg7pdf'],
  ['UR30-1300 and a factor of ten','The CB7 web page lists ±0.01 mm. The corresponding data sheet lists ±0.1 mm. The earlier SW 5.26 UR30 manual also says ±0.1 mm for that model. Get a written specification for the proposed build.','o-ur30-1300','ur30g7pdf','s30manual']
 ]))+note('Renaming and upgrades',`The FAQ describes UR5e and UR10e changing names to UR7e and UR12e. The Malaysian page describes upgraded models. A UR5e sheet still specifies 5 kg. Keep the name reported by the plant and require written confirmation of permitted load for the serial in question. ${ref('swfaq','FAQ')} · ${ref('swapmy','Malaysia')} · ${ref('s5','UR5e manual')}`))+
 section('load','Which nominal figures clear two thresholds?','Enter the mass of all parts held together, the complete tool mass and a nominal reach requirement in the catalogue convention. Enter 0 for tool mass only when no tool is fitted. Local comparison only. An engineer still has to verify the whole trajectory.',
 screening+`<noscript><p>Use the catalogue tables above to compare mass and reach without JavaScript.</p></noscript>`+
 fine('This arithmetic screen uses standard ratings in the CB5 and CB7 rows with a single reach figure. It omits the disputed CB5 UR7e and all earlier rows. The UR30-1300 comparison uses load and reach only. Its repeatability remains unresolved. It ignores extended ratings and does not check pose, offset, inertia, mounting, speed, force, cable routing, joint limits, collision, tolerances or safety. A match is a question for the supplier.')+
 dl(lines([
  ['Include both parts at exchange','For a dual gripper, weigh the complete tool carrying a blank and a finished part. Check centre of gravity and inertia in every loaded and released state. The grip and fasteners need their own ratings.','uweight','wst'],
  ['Check conditional payload','UR’s November 2024 notice ties the UR20 and UR30 label change to crane mode, software 5.19 and starting serials. An extended figure depends on the manual’s boundary conditions. Do not generalise it to every orientation or controller.','upayload','s30manual','ur20g7pdf','ur30g7pdf'],
  ['Check reach with the fixture','UR Studio offers browser simulation. Model the wall of the machine, door, tray, second tool and hose. Verify the concept on the actual machine with a qualified integrator before accepting it.','o-ur-studio']
 ])))+
 section('control','Will the installed software still work?','PolyScope is the operator and programming environment. A URCap adds functions such as a tool interface. Ask for the version of each item in a quote.',
 table(['Combination','What to verify','Documents'],[
 ['Earlier CB systems','Identify the controller and SW branch first. The linked CB-Series manuals cover SW 3.15. Avoid assigning the latest interface to a historical installation.',refs('cb3manual','cb5manual','cb10manual')],
 ['e-Series with CB5','The FAQ associates CB5.5 with PolyScope 5 and CB5.6 with PolyScope X for earlier e-Series names. Confirm the build on the actual controller and use the matching manual.',refs('swfaq','o-cb5','um5','umx')],
 ['CB7 Core','Confirm TP7, PolyScope X, peripherals, safety settings and support for each program and URCap. Include a witnessed restore before agreeing to an upgrade.',refs('glaunch','o-cb7-core','o-polyscope-x')],
 ['Supplier software','Separate development paths exist for PolyScope 5 and X. Obtain a compatibility matrix, licence terms, update policy and rollback plan for the gripper, camera and machine interface.',refs('urc5','urcx','o-polyscope-5')]
 ],'Controller and software questions')+fine(jump('cell','Choose the rest of the equipment.')+' '+jump('operations','Plan the handover.')));
}

export function tooling(){
 return intro('Tools, vision and software','What goes around the arm?','Put the part on the table and ask two people to load it the same way. If each has to find a different edge, turn it over or wipe away oil, those actions belong in the automation budget.')+
 jumpbar([['presentation','Presentation'],['hand','Grippers'],['assembly','Assembly'],['inspection','Inspection'],['carton','Pallets'],['reuse','Compatibility']])+
 section('presentation','Can the part arrive in a known position?','The cheapest way to recognise a part may be to keep it oriented after the previous operation.',
 table(['How it arrives','What to compare','What can make it fail','Field record'],[
 ['In a tray','A locating nest and mechanical fingers. Count the upstream labour that fills each tray.','Mixed lots, a shifted pocket, a full drawer or a part left in the chuck.',project('ergoseal')],
 ['In a rail','A controlled feed with an escapement and a presence check.','Two items delivered at once, an empty track or a change in dimensions.',project('optimas')],
 ['Flat but disordered','A flexible feeder, controlled lighting and 2D vision. Ask if a chute or bowl could do the same work.','Touching caps, reflections and the time it takes to recirculate an unpickable part.',project('evco-assembly')],
 ['Loose in a deep bin','A 3D sensor, collision-aware picking, a reorientation station and a reject route.','Oil, hidden faces, an empty corner or a part that slips after the scan.',project('flywheel')+' · '+project('schaeffler')]
 ],'Proposed alternatives for incoming material')+refs('asyc','asyr','cog','usi'))+
 section('hand','A gripper has its own limits','These are alternative components to investigate. The site links identify the tools attributed to the actual projects.',
 cards([
  tile('Pneumatic · installed example','PHD Pneu-Connect','At '+project('toolcraft')+', the gripper was one part of a larger pneumatic installation. Ask for the selected fingers, jaw force at extension, valve, pressure monitoring, air treatment and response to a supply failure.',refs('phd','tool')),
  tile('Electric · comparison only','OnRobot RG2','The supplier lists a 2 kg payload and up to 110 mm stroke. Finger length, part geometry and surface finish matter. For a dual change, quote both tools and the adapter. This is a comparison option for '+project('wst','WST-style changeovers')+'.',refs('onr','onq','ondweb')),
  tile('Vacuum · installed example','PIAB CPT','Columbia/Okura names the tool on the UR20 at '+project('bobs')+'. Include the energy source, vacuum monitoring, release, leakage and a risk assessment for dropping a carton. Test damaged and porous packs.',refs('bobi','casebob')),
  tile('Holding the work · installed example','A casting meets a fixed grinder','At '+project('bw-deburr')+', the UR16e held the workpiece with a pneumatic tool. A 14 kg casting on a nominal 16 kg arm leaves only 2 kg in simple mass arithmetic. Check the actual tool, offset, inertia and process forces.',refs('bwi','ur16epdf','uweight'))
 ],2))+
 section('assembly','What if a cap is missing?','At EVCO the equipment that presents, seats and checks a cap does much of the work that a photograph might attribute to the arm.',
 rows([
  ['01 / Feed','Find the cap','An Asycube feeder and a Cognex camera present parts. Ask for the actual camera, lens, light, feeder surface and supported controller. The Cognex plugin is one reference, with no confirmation of its use at this site.',refs('evco','asyc','asyr','cog')],
  ['02 / Fit','Check the seating','The published story identifies an FT 300 sensor. Robotiq limits its FT 300 family to CB-Series here. UR’s title uses e-Series names while its body uses UR5 and UR10. Resolve the generation before copying the design.',refs('evco','ft')],
  ['03 / Verify','Check the fill','The scale catches a different problem from the seating check. Trial missing caps, partial fills and parts whose weight passes but whose cap is crooked. Agree who deals with a rejected gearbox.',refs('evco')],
  ['04 / Keep up','Allow for the second pick','At Schaeffler, a part facing the wrong way needs a flip and another pick. Time the slow mix against the 12-second line requirement. '+project('schaeffler','Look at labour reassignment as well.'),refs('sch')]
 ]))+
 section('inspection','Who decides that a part is good?','The detection equipment and the handling equipment can have different suppliers, failure modes and acceptance tests.',
 dl(lines([
  ['BW Industrie · tube dimensions','Two cameras inspect tubes. The operator’s equipment list cannot identify the arm at this station. Give quality staff a reference gauge and a blinded sample near each tolerance limit. Repeat with different lighting and after a tool change. '+project('bw-inspection','Read the record.'),'bwi','bwo'],
  ['Schneider Electric · electrical test','Suction cups take parts to a test station. Ten seconds is a cadence requirement. Collect the distribution of completed tests, including no-picks and retests. Trace each part to its own test result. '+project('schneider-be','Read the record.'),'schbel'],
  ['Ford Romania · engine check','The UR10 account in Craiova assigns different work to production and training arms. A training asset belongs outside the line throughput calculation. '+project('ford-ro','Read the record.'),'rom']
 ]))+note('Two errors to price separately','Count bad parts accepted out of all known bad samples. Count good parts rejected out of all known good samples. Record a separate “no result” category and who inspected it. A faster station can still increase the cost of quality.'))+
 section('carton','How high does the last carton have to go?','A reach figure by itself will not tell you whether the gripper clears the far corner of the top layer. Bring a full pallet drawing, carton weights, stacking rules and exchange times.',
 split(picture('photo6'),dl(lines([
  ['Oregon · miniPAL+','Bob’s Red Mill used a UR20 with a PIAB tool and Rocketfarm PALLY. That layout avoided a lift. Request the lowest pickup, highest placement and worst corner trajectory for your own carton.','casebob','bobi'],
  ['Germany · a pair of cartons','Raumland uses a wide vacuum tool and two pallet positions. Include the double pickup in the load model and time the human exchange of a full pallet.','raum','rmi'],
  ['England · dairy products','The Ornua case describes a PE20, UR20 and Material Handling Copilot. Verify tool compatibility, cleaning, recipe changes and pallet stability. A manual needs a matching serial range.','ornua','raruk','rpe'],
  ['Brazil · eight products','Natura’s supplier reports roughly 120 days for integration and three for arm configuration. A 70-product-per-minute packing rate does not establish the rate of the line.','natura']
 ]))))+
 section('reuse','Before reusing an existing design','The UR+ directory is a place to find suppliers. The combination running at a reference site may use older software.',
 table(['Ask for','Why this belongs in the order','Starting points'],[
 ['Exact bill of materials','Arm, controller variant, cable lengths, cabinet, pedestal, end tool, fingers, pneumatics, feeder, guards, sensors, power and spare wear parts. Identify the owner of every interface.',refs('o-ur-plus','o-marketplace')],
 ['Executable versions','List PolyScope, every URCap, machine firmware, fieldbus, licence, backup and recovery files. Confirm your right to modify each. Product lines have changed since some of the accounts.',refs('urc5','urcx','pally')],
 ['A kit and a custom alternative','A packaged tending system still needs workholding and a machine-specific interface. Compare an earlier kit guide with the written compatibility of the offered release.',refs('robqsg','ondweb')],
 ['Acceptance evidence','Use real incoming stock, complete changeovers, signed quality checks, validated safeguards and a run on the intended shift. Include support after handover.',jump('buying','Build a request for quotation')+' · '+jump('operations','Plan commissioning')]
 ],'Scope of an installed cell'));
}
