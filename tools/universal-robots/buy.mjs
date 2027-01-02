import {h,kicker,dl,intro,section,jumpbar,note,fine,table,tile,cards,rows,bullets,go,jump,project,byId,refs,ref,lines,download,split} from './kit.mjs';
export const offerFields=[
 ['Task and site','Country, line and part family. Name the people responsible by role.'],
 ['Current process','What delays an accepted part? State output, paid hours, rejects and work sent outside.'],
 ['Comparable alternatives','Describe the manual, fixed automation or outsourced alternative being priced.'],
 ['Part mix and demand','Good units per scheduled shift, realistic orders, lot sizes, number of shifts and peak mix.'],
 ['Trial materials','Drawing revision, weights, surfaces, tolerances, a second part and known bad samples.'],
 ['Interface and space','Machine, controls, door, workholding, infeed, outfeed, route, floor, utilities and space restrictions.'],
 ['Performance test','Set a run length, accepted quantity, intervention limits, changeover time and traceability.'],
 ['Safety and quality owners','Identify the responsible integrator, local requirements, validation, authorised recovery and sign-off.'],
 ['Handover and service','Specify training by shift, backup, software rights, language, response, repair and spares.'],
 ['Commercial basis','Currency, tax, incoterm, delivery point, downtime window, milestones and remedies.']
];
export const termsList=[
 'Price the complete installed cell. Itemise the arm, controller, tool, fixture, sensing, guarding, machine work, software, labour, freight, training, validation and initial spares. State exclusions and what the buyer must supply.',
 'Return the exact models, revisions and a signed compatibility list. Identify each subcontractor, the party responsible for the complete application and a similar installation in this market.',
 'Describe the trial, remedy for failure, factory and site acceptance, test data supplied and who authorises production. Price an extra part change and manual fallback.',
 'Separate recurring costs from the initial price. State warranty start, service coverage, consumables, renewal rates, end-of-life support, access rights, data handling and exit terms.',
 'Show delivery milestones, price validity, tax treatment, currency, payment triggers, cancellation charges, time to restore service and support after handover. Flag all assumptions.'
];
const brief=`<div class="ir-local ur-panel" data-request><div class="ir-fields">${offerFields.map(([name,ex])=>`<label>${h(name)}<textarea autocomplete="off" rows="4" maxlength="1600" placeholder="${h(ex)}" spellcheck="false" data-topic="${h(name)}"></textarea></label>`).join('')}</div>
<h3>Ask every bidder to respond to these points</h3>${bullets(termsList)}
<div class="ir-actions"><button type="button" class="ir-btn" data-rfq>Download draft (.txt)</button><button type="button" class="ir-btn" data-print>Print chapter</button>${download('request.txt','Blank brief')}</div>
<p role="status" data-progress></p></div>`;
export const partners=[
 ['USA · Washington','Rapid Design Solutions','Toolcraft · pneumatic tending and CNC integration','toolcraft','tool rds'],
 ['USA · Wisconsin','PCC Robotics','WST Fab · turnkey supply and instruction','wst','wst pcc'],
 ['USA · Illinois','DesignHawk','Ergoseal · handling system with drawers','ergoseal','ergo'],
 ['USA · Michigan','Michigan Manufacturing Technology Center','JC Gibbons · assessment and loan through the public extension programme. Installer undisclosed.','gibbons','jgnist gibbons'],
 ['USA · Oregon','Columbia/Okura','Bob’s Red Mill · miniPAL+ system supplier','bobs','bobi casebob'],
 ['Netherlands','Gibas Automation','Heemskerk · integration partner alongside in-house engineering','hee-cnc','gibas heem'],
 ['Belgium','ICA Industrial Automation and Industrial Cobotics','Schneider Electric · integrator and distributor respectively','schneider-be','schbel'],
 ['England','RARUK Automation and Robotiq','Ornua · selection and palletising system','ornua','raruk ornua'],
 ['Spain · Valencia','NUTAI','Ford · remote-support software trial. Original arm installer unknown.','ford-es','ford'],
 ['Tunisia','Enova Robotics','Sartex · process integration and software','sartex','sar'],
 ['New Zealand','Design Energy','ASSA ABLOY · distribution, integration help and training','assa','assa'],
 ['Malaysia','Sensata’s internal team','Design and engineering within the plant. No third-party service inferred.','sensata','sensata']
];
export function buying(){
 return intro('Purchasing / A comparable scope','Who will deliver the cell?','Invite the machine builder and the person who sets up the next job to the first review. A supplier can quote an arm from a weight and a distance. An integrator needs to see the shifts, fixtures, faults and orders.',go('buying','Prepare a brief','primary','#brief')+go('contracts','Check public orders'))+
 jumpbar([['first','First visit'],['suppliers','Named partners'],['offers','Compare bids'],['delivery','Delivery terms'],['brief','Request a quote']])+
 section('first','What happens before an order?','A small shop can reduce the cost of a wrong choice by making the first purchase a trial.',
 rows([
 ['Production manager','Choose the job','Review the last representative orders. Separate lost sales, overtime, quality losses and difficult work. Identify the operation that prevents another accepted unit from shipping. Test an easier fixture or process change first.',fine(jump('cnc','A machine shop example.'))],
 ['Manufacturer','Walk the line','UR describes matching a buyer with a robotics engineer and a Line Walk service to assess the facility. UR describes a prioritised report and cost and return analysis. Ask what the visit costs, who receives the drawings and whether the deliverable includes a timed process map and alternative designs.',refs('urstart','o-line-walk')],
 ['Buyer and adviser','Borrow or run a trial','The Michigan extension programme assessed equipment and lent a UR5e to JC Gibbons. Obtain written terms for the equipment, supervision, damage, return freight, engineering effort and results. Check whether such a programme exists locally.',refs('jgnist','gibbons')],
 ['Integrator and operator','Use the same part across bids','At ASSA ABLOY NZ three suppliers were invited to tackle the same work. Give them the same parts, acceptance definition and working time. Let an employee perform the second changeover under approved conditions.',refs('assa','wst')],
 ['Finance and operations','Approve the complete proposal','Compare cost per accepted unit and the downside if volume falls. Agree a fallback process, milestones, the right to inspect results and what happens if the cell fails the site test.',fine(jump('costs','Calculate a like-for-like comparison.'))]
 ]))+
 section('suppliers','Which firms have done similar work?','The locations below refer to projects. A reference identifies a role on that job. Confirm current coverage, certified staff, service radius, language and the exact equipment with the bidder.',
 table(['Project market','Named participant','Work described','Evidence'],partners.map(([region,name,role,id,keys])=>[h(region),h(name),project(id,role),refs(...keys.split(' '))]),'Project references, without endorsement')+
 note('Ask for the right reference','A distribution agreement does not show who can repair a chuck interface. Ask for the integrator who can bring the same machine and controller back into production on a late shift. Check whose staff make the visit and how travel is charged. '+ref('urstart','UR’s route to a local specialist')+' · '+ref('o-marketplace','UR Marketplace')))+
 section('offers','Which offer would you sign?','Ask for a comparable scope before negotiating a discount. A low opening price can leave the plant paying for the interface twice.',
 table(['Route','What you gain','Check before comparing'],[
 ['Keep the present process','Little commissioning risk. The baseline may already include overtime or outside machining.','Include what it would cost to meet the same demand over the same horizon.'],
 ['Dedicated loader or improved fixture','Potentially fewer decisions per cycle on a stable part.','Price the next variant, human loading, guarding and recovery. Obtain a real alternative quote.'],
 ['Arm and internal engineering','Control over programs and changeovers. '+project('junior','Junior')+' built a portable cell.','Cost engineering time, responsibility for integration, validation and the next employee’s training.'],
 ['Packaged or custom cell','One supplier can take responsibility for the interfaces if the contract says so.','Name the prime contractor, acceptance tests, exclusions and ongoing rights to drawings and code.'],
 ['Lease or finance','UR describes an arrangement with DLL. '+ref('o-collaborative-robot-leasing','Read the offer.') ,'Request local eligibility, deposit, rate, term, included equipment, final payment, residual value, service and early exit. Compare all cash flows on the same basis.']
 ],'Commercial alternatives for a single task')+
 cards([
 tile('Trial','Pay for evidence','Separate engineering for the trial, travel and materials. Confirm which amount is credited if the order proceeds. Record who owns the test parts, video, program and results.'),
 tile('Factory acceptance','Witness the build','Agree the real machine or a documented substitute, variant mix, failure handling and site-dependent exclusions. Keep open issues attached to the shipment.'),
 tile('Site acceptance','Release the final milestone','Test the delivered cell against real utilities and people. Tie sign-off to quality, safety, service and a representative shift. Agree cure, retest and rejection rights in the purchase order.')
 ]))+
 section('delivery','Who takes the risk during delivery?','The published standard terms are a useful check against an actual offer. Confirm the seller, jurisdiction, applicable revision, agreed amendments and which terms govern any local reseller.',
 dl(lines([
  ['Sections 17.1 and 17.6','In the October 2025 terms, the default is Ex Works at the supplier’s place unless the written confirmation says otherwise. The buyer provides loading resources at its expense. Agree freight, insurance, export and import arrangements, unloading and positioning in writing.','terms'],
  ['Sections 17 and 18.1','Title and risk pass at delivery, including deemed delivery under the document. Check what happens if the building or machine is late. Separate receipt of boxes from site acceptance.','terms'],
  ['Section 19.2','For defects apparent at a reasonable incoming inspection the terms require prompt notice, with a 14-business-day outer limit. Record packaging and serials on arrival. Use the deadline in your own agreement.','terms']
 ]))+fine('An example of supplier terms for commercial review. Obtain local advice for the actual transaction. '+jump('operations','Plan receiving, installation and the first shift.')))+
 section('brief','Draft a request for quotation','Use a generic part identifier and omit personal, confidential and security details. The tool builds a local text file. It sends nothing to a supplier. Save it before leaving this page. Blank items are marked for review.',brief);
}

export function operations(){
 return intro('Integration / Plant handover','From delivery to a working shift','Ask for three dates. When does the hardware arrive? When can the cell produce an accepted part? When can the next shift operate and recover it without the project team? They can be weeks apart.')+
 jumpbar([['ready','Receiving'],['risk','Safety'],['local','Jurisdictions'],['people','Training'],['stops','Exceptions'],['support','Support'],['access','Data']])+
 section('ready','The work starts before the truck arrives','A proposed handover record for the buyer, the machine builder and the integrator. Follow the specific lifting, mounting, isolation and commissioning instructions supplied with the equipment.',
 table(['Milestone','Responsible team','Evidence to retain'],[
 ['Before shipment','Plant engineering and integrator','Signed layout and interfaces, risk assessment in progress, utilities and isolation plan, floor and anchoring review, access route, unloading allocation and a list of factory test exceptions.'],
 ['Incoming inspection','Receiving and buyer','Match packages and serials to the order. Record condition, preserve notices, verify tools, manuals and licences. Report defects within the contractual window. '+jump('buying','Check sample delivery terms.','#delivery')],
 ['Before first power','Responsible integrator and site safety lead','Record the application assessment, protection design and checks for the installed equipment. Limit access to authorised people. Plan safe testing and validation with the machine maker.'],
 ['Commissioning','Qualified integrator and site technical staff','Verify the complete installation, safety functions, modes, signal exchange, loss of energy and fault responses under a controlled validation plan. Document settings and remaining hazards.'],
 ['First conforming batch','Quality and production','Inspect first pieces and trace material, recipe, gauges, rejects and rework. Witness authorised recovery, the second variant and handover to another shift.'],
 ['Site acceptance','Accountable site owner','Close outstanding safety and quality issues. Obtain signed results, declarations as applicable, validated backups, service contacts and the list of authorised users. Agree a follow-up at sustained volume.']
 ],'What the buyer should be able to retrieve')+refs('risk','safeio','iso','terms')+
 note('Two very different clocks',`At ${project('bobs')} unboxing and assembly reportedly took hours. At ${project('natura')} the supplier distinguishes three days of robot configuration from about 120 days of integration. These measurements cover different jobs and milestones.`))+
 section('risk','What could hurt somebody here?','Start with the whole application. The tool, a sharp blank, the chuck, stored energy, a dropped load and a passing forklift can all change the safeguards required.',
 dl(lines([
  ['Who owns the assessment?','The UR5e SW 10.11 manual puts responsibility for the application risk assessment on the integrator. A buyer doing the integration may carry that role. The assessment starts before initial power and continues through integration, operation, teaching and maintenance.','risk'],
  ['What has to be demonstrated?','A qualified team should document hazard reduction and validate the chosen protective functions on the actual cell. Include entry during a jam, a failed grip, unexpected movement of the machine and access after an interruption. Preserve the test results.','iso','collab','safeio'],
  ['Can people work beside it?','Determine the need for separation, guarding and other protective measures from the task. The UR20 pallet example has guarding on three sides and sensing at the approach. A loss of vacuum or a sharp edge changes the problem.','casebob','schbel','bwi'],
  ['What changes require review?','A new part, new fingers, a different mounting position, software update or higher rate may affect risk. Assign change control, reassess affected functions and obtain the required validation before returning the altered setup to use.','risk','gcheck','iso']
 ]))+note('Release condition','Keep production on hold while safeguards, responsibilities or safe recovery remain unresolved. The following questions support procurement review. Only the qualified team can define and validate the safe procedure for the specific installation.'))+
 section('local','Which requirements apply at this site?','These starting points have different legal status. Confirm the date, jurisdiction, applicable standards, language and responsibilities with a competent local specialist.',
 table(['Market','Check at order and commissioning','Official source'],[
 ['EU, including Spain','The Commission identifies 20 January 2027 for the transition to Regulation (EU) 2023/1230. Check first placing on the market, putting into service, substantial modification and the rules applicable to the completed cell. Review Directive 2006/42/EC for the earlier period.',ref('euact')],
 ['United States','Use the OSHA technical manual to frame the hazard review and robot-system lifecycle. Establish which federal and state requirements apply, including control of hazardous energy. The manual is guidance.',ref('osha')],
 ['Great Britain','HSE’s PUWER overview covers suitability, safe condition, inspection, information and training for users of work equipment. Review the separate supply obligations with the responsible parties.',ref('ukuse')],
 ['New Zealand','Use WorkSafe’s machinery guidance to structure a local review of hazards and guarding. Check current law and standards separately from older guidance.',ref('nzuse')],
 ['Other markets','Request local conformity, electrical, workplace, access and recordkeeping requirements. ISO 10218-2:2025 concerns applications and cells. Check adoption and the applicable edition locally. ISO/TS 15066 offers additional collaborative guidance.',refs('iso','collab')]
 ],'International starting points, checked 29 December 2026')+fine('ISO references identify public scope material. This study does not reproduce the standards or certify compliance.'))+
 section('people','Can each shift run the cell?','UR Academy has separate learning paths. The cited e-Series Core Track lists eight modules. Choose the track for the actual pendant and software. Include practice on the supplied fixtures under qualified supervision.',
 table(['Role','Proposed practical assessment','Evidence'],[
 ['Operator','Identify good and suspect material, follow the approved loading routine, recognise an abnormal state and know when to call for help.','Observed standard run and escalation, signed by the trainer.'],
 ['Setter','Complete an authorised changeover, select the released version, verify the first piece and preserve traceability.','Time to first conforming part on a second variant.'],
 ['Maintenance','Use the approved isolation and service procedures for the machine and cell. Identify prohibited interventions and restore only under the authorised plan.','Competence record, controlled restore test and service escalation.'],
 ['Engineer and safety lead','Control versions and changes, arrange validation and explain how a configuration is released.','Record of the affected risk review, tests and authorisation.']
 ],'Example local competency matrix')+refs('a5','ace','acx')+
 fine('At '+project('wst')+' an engineer trained two colleagues after supplier instruction. '+project('sensata')+' describes four technicians returning from training in Singapore. Ask who is available on weekends and what happens when the only programmer leaves.'))+
 section('stops','What happens in the middle of the night?','Have the supplier document each exception in a supervised acceptance test. These are responsibilities to resolve, never instructions to enter or restart equipment.',
 table(['Event','Questions for the handover','Count in the operating log'],[
 ['Part slips or clamp fails','What detects it? Who controls access and verifies the state of the machine and workpiece?','Stops, spoiled parts, staff time and time to the next good part.'],
 ['Quality result missing','Where is the last verified part? Who quarantines the affected lot and authorises release?','Units held, retest time, scrap and escapes.'],
 ['Full output or empty input','Can the supplier show the actual time between visits with the proposed part mix?','Visits per shift, response delay and machine waiting time.'],
 ['Service interruption','Who can isolate a failed component, authorise a restore and confirm the approved version? What fallback is validated?','Remote wait, travel, parts, restoration and quality approval separately.']
 ],'Exception log for the trial')+fine('Only count lost production once. Human attendance and time lost at the machine are separate measures. '+jump('costs','Test an interruption in the cost model.')))+
 section('support','Who answers, who travels and who fixes it?','Put the arm, gripper, sensors, fixture, machine and application on the same maintenance register. Each may have a different service owner.',
 dl(lines([
  ['Included and optional services','UR describes a standard warranty, customer portal and 24/7 technical help. Ask for the local warranty, start date, exclusions, language, ticket priority and coverage for tools and machine interfaces.','o-included-with-a-cobot','o-24-7-support'],
  ['Maintenance and service levels','UR describes two on-site preventive visits per year in its UR Care plans. Confirm country and plan. Price travel, spare modules, labour outside service hours and support for the integrated system separately.','o-preventive-maintenance','o-service-plan','o-on-demand-service','o-on-site-support'],
  ['Schedule by delivered version','Match the manual’s inspection rows to asset serials and site conditions. Include arm, cabling, control box, pendant, end tool and protective devices. The g-Series and CB7 pages provide separate schedules. Record collision-related checks and who may perform them.','inspection','maint','gcheck','cb7check'],
  ['End of use','Ask whether repair, refurbishment or redeployment is economical. Budget removal, data handling, licence transfers, drawings, training and fresh validation. An obsolete controller can limit the value of the arm.','o-refurbishment','ucb']
 ])))+
 section('access','What can the supplier see or change?','Separate production records from remote control. Give the plant responsibility for authorisation, access logs and withdrawal of permission.',
 split(dl(lines([
  ['Valencia · UR10e','NUTAI describes testing CobotVNC on an existing line robot at Ford. The account does not establish a permanent connection, remote motion approval or plant-wide licensing. '+project('ford-es','Check the trial.'),'ford'],
  ['Before permitting access','Agree who may connect, for what purpose and duration, how actions are reviewed and who remains responsible for safety. Have IT and engineering review network isolation, authentication, backup, updates and incident escalation.','o-product-security']
 ])),dl(lines([
  ['Capture the right records','UR’s Real-Time Data Exchange documentation describes rates up to 500 Hz on e-Series and UR Series, with possible skipped outputs. Record gaps and clock alignment. Combine controller status with gauge results, shift hours and orders.','rtde'],
  ['Minimise data','Prefer an anonymous shift identifier, job code, timestamps, state, reason, intervention and good or rejected counts. Set retention and export rights. Check whether vision systems can capture staff or proprietary work.','o-product-security']
 ]))));
}
