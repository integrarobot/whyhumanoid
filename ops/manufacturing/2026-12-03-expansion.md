# Manufacturing evidence expansion, 3 December 2026

Requested by Javier: extend the search across the remaining manufacturers and publish sourced manufacturing data while distinguishing goals from completed output.

## Coverage and source discipline

The catalogue screening inventory contains 186 makers/platforms. The initial ten already had coverage. All other 176 were screened; this pass establishes 39 additional numeric claims for 27 makers. The resulting public projection covers 37 makers, 57 manufacturing claims and one identity record. Screening is discovery, not a census of physical factories and not proof that other companies have no capacity.

The 19 previous source records are unchanged. The native source now has 59 rows including its header. A bounded readback matched all 1,298 cells; the existing native table, option lists, frozen rows/columns and body formatting were preserved and extended. The public projection is generated only from that readback. The private screening audit, source captures and source receipts remain outside Git.

## Review decisions

- Capacity, completed production, deliveries, production rates, targets and line cadence have separate types. No annualisation, company totals or rankings.
- Astribot states approximately 10,000 units of combined S/T capacity without a time denominator. The original unit is retained and both the profile and summary say that the period is unspecified.
- EngineAI’s first-batch release supports 15 minutes per robot. Its 10,000-unit delivery capability has no annual denominator and is not promoted to annual capacity or completed output.
- Holiday’s approximately ten units include unfinished assembly. No completed-output record is created from this mixed count.
- GENISOM’s cumulative figure includes embodied robots across its portfolio, including quadrupeds; it is not assigned to NE01 humanoids. Joint-module output is excluded.
- Addverb’s 2023 sustainability report supports historical warehouse-robot capacity, not Elixis capacity. Pudu’s factory and cumulative milestone cover service robots, not a D9-only factory. AiMOGA’s line figure applies to Argos robot dogs, not Mornine humanoids.
- X-Humanoid’s 1,000th customized prototype is a cumulative pilot-platform milestone, not 1,000 commercial deliveries or robots built on launch day. Its source page is dated September but describes January events; event and source dates remain separate.
- XPeng’s 2.5-minute line design is explicitly a target at full capacity, with hardware mass production planned for January 2027. Wandercraft’s one-robot/hour wording mixes target and capability, so it is conservatively classified as a cadence target. Its million/year aspiration has no attainment year.
- NEURA’s five-million goal is cumulative delivery ambition through 2030, not annual factory capacity. Faraday Future’s 50,000/year is a five-year plan for multiple robot types, not installed capacity.
- The Rainbow Robotics half-year filing explicitly omits comparable capacity/performance/utilisation tables because its products are diverse and made to order. Its separate 900 RB cobots/year and approximately 120 mobile humanoids/year are retained as stated capabilities, not actual output.
- Kivnon’s release is undated. Its upload path is not a publication date. Approximately 1,000 mobile robots/year is a reported manufacturing/deployment rate, distinct from its cumulative 5,000-unit milestone.
- Zeroth’s W1 is tracked. Its expected capacity of up to 3,000/day is a future goal for W1, not a measured rate or Jupiter humanoid capacity.
- Source claims in interviews remain attributed. Press-only claims are labelled `press_report`, not incorrectly assigned to a manufacturer statement or independent audit.
- Candidate figures from unrelated actors, component factories, unsourced aggregators or insufficient originals were not promoted. This includes the unsupported Kepler 1,000/year claim in the reviewed release (the release does not contain that number), an Elite brochure that does not contain the claimed capacity, and mixed model or factory scopes in secondary directories.

## Added claims

| Manufacturer | Metric | Original quantity | As of | Source |
| --- | --- | --- | --- | --- |
| Agile Robots | capacity | up to 10000 robots/year | 2026-11-12 | [Agile Robots](https://www.agile-robots.com/en/news/detail/physical-ai-leader-agile-robots-raises-500-million-series-f-funding/) |
| Addverb | capacity | 60000 robots/year | 2023 | [Addverb](https://addverb.com/wp-content/uploads/2025/09/Addverb-ESG-Sustainability-Report.pdf) |
| Addverb | capacity | 100000 robots/year | 2023 | [Addverb](https://addverb.com/wp-content/uploads/2025/09/Addverb-ESG-Sustainability-Report.pdf) |
| Astribot | capacity | approximately 10000 robots | 2026-11-03 | [Astribot via PR Newswire](https://www.prnewswire.com/apac/news-releases/astribot-reaches-rmb-15-billion-valuation-after-four-funding-rounds-highlights-scaling-deliveries-and-profitability-at-hong-kong-fintech-week-302927994.html) |
| EngineAI | cycle_time | 15 minutes/robot | 2026-05-29 | [EngineAI via PR Newswire](https://www.prnewswire.com/news-releases/engineai-launches-shenzhen-intelligent-manufacturing-base-as-first-batch-of-t800-humanoid-robots-roll-off-the-production-line-to-begin-mass-delivery-302785446.html) |
| GENISOM | production_total | > 15000 robots | 2026-06 | [GENISOM](https://www.genisomai.com/en/newsdetail/genisom-ai-series-b-funding-embodied-ai-robots) |
| Holiday | capacity | approximately 100 robots/year | 2026-10-15 | [Edaily](https://en.edaily.co.kr/news/eda202610155288/) |
| Holiday | capacity_target | 1000 robots/year | 2026-07-13 | [Seoul Economic Daily](https://en.sedaily.com/business/2026/07/13/humanoid-developer-holiday-robotics-raises-155-billion-won) |
| Foundation | capacity | 1000 robots/year | 2026-11-14 | [The San Francisco Standard](https://sfstandard.com/2026/11/14/humanoid-war-robots-soma-startup/) |
| Foundation | capacity_target | 5000 robots/year | 2026-11-14 | [The San Francisco Standard](https://sfstandard.com/2026/11/14/humanoid-war-robots-soma-startup/) |
| Feather | capacity | 30 robots/month | 2026-09-24 | [Humanoids Daily](https://www.humanoidsdaily.com/news/feather-launches-30000-wheeled-humanoid-developers-7-6m-funding) |
| Feather | capacity_target | 200 robots/month | 2026-09-24 | [Humanoids Daily](https://www.humanoidsdaily.com/news/feather-launches-30000-wheeled-humanoid-developers-7-6m-funding) |
| Robros | production_total | 36 robots | 2026-08 | [ROBROS, reproducing Edaily](https://www.robros.co.kr/en/news/1970c7b3-f9f7-4019-9634-4e9fcf14c453) |
| Wirobotics | capacity_target | > 300 robots/year | 2026-05-15 | [Korea Biomedical Review](https://www.koreabiomed.com/news/articleViewAmp.html?idxno=31677) |
| X-Humanoid | capacity | 5000 robots/year | 2026-01-29 | [X-Humanoid](https://www.x-humanoid.com/news-view-342.html) |
| X-Humanoid | production_total | 1000 robots | 2026-01-29 | [X-Humanoid](https://www.x-humanoid.com/news-view-342.html) |
| XPeng | cycle_time_target | 2.5 minutes/robot | 2026-11-25 | [XPENG](https://www.xpeng.com/gb/news/01a2302e5aa5a1e838d68a02a21103d4) |
| Pudu | capacity | 100000 robots/year | 2025-06-10 | [Pudu Robotics](https://www.pudurobotics.com/uk/about/news/684819d0f78ce700438c715a) |
| Pudu | production_total | 100000 robots | 2025-06-10 | [Pudu Robotics](https://www.pudurobotics.com/uk/about/news/684819d0f78ce700438c715a) |
| Kivnon | production_total | 5000 robots | not dated | [Kivnon](https://www.kivnon.com/wp-content/uploads/2023/07/Kivnon-5000th-AGV-PR-English-Final.pdf) |
| Kivnon | production_rate | approximately 1000 robots/year | not dated | [Kivnon](https://www.kivnon.com/wp-content/uploads/2023/07/Kivnon-5000th-AGV-PR-English-Final.pdf) |
| UniX | shipments_period | > 100 robots | 2025-12 | [UniX](https://www.unix-group.ai/About-Unix-AI) |
| Zeroth Robotics | capacity_target | up to 3000 robots/day | 2026-01-07 | [AJP / Aju Press](https://www.ajupress.com/view/20260107153356586) |
| Wandercraft | cycle_time_target | 1 hours/robot | 2026-10-16 | [Wandercraft press release via Free Press Releases](https://www.freepressreleases.co.uk/releases/with-the-opening-of-its-new-factory-wandercraft-aims-to-become-the-global-leader-in-humano/) |
| Wandercraft | production_target | 1000000 robots/year | 2026-10-16 | [Wandercraft press release via Free Press Releases](https://www.freepressreleases.co.uk/releases/with-the-opening-of-its-new-factory-wandercraft-aims-to-become-the-global-leader-in-humano/) |
| Magiclab | capacity_target | 10000 robots/year | 2026-08-12 | [Wuxi municipal government](https://en.wuxi.gov.cn/2026-08/12/c_1204986.htm) |
| Leju | capacity | > 10000 robots/year | 2026-04-14 | [Shenzhen government, citing China Daily](https://www.sz.gov.cn/en_szgov/news/infocus/aisz/news/content/post_12733795.html) |
| Leju | cycle_time | 30 minutes/robot | 2026-04-14 | [Shenzhen government, citing China Daily](https://www.sz.gov.cn/en_szgov/news/infocus/aisz/news/content/post_12733795.html) |
| Leju | cycle_time | 2 hours/robot | 2026-04-14 | [Shenzhen government, citing China Daily](https://www.sz.gov.cn/en_szgov/news/infocus/aisz/news/content/post_12733795.html) |
| Deep | capacity | 20000 robots/year | 2026-06-29 | [DEEP Robotics via Newsfile / FinancialContent](https://www.financialcontent.com/article/newsfile-2026-6-29-deep-robotics-hosts-global-partner-conference-unveiling-1xn-strategy-to-accelerate-commercial-embodied-ai-worldwide) |
| Guanggu Dongzhi | capacity_target | 300 robots/year | 2025-08-29 | [Invest in Dongguan / Dongguan+](https://fipc.dg.gov.cn/ywb/newsevents/photonews/content/post_4428098.html) |
| Faraday Future | capacity_target | 50000 robots/year | 2026-09-29 | [Faraday Future](https://www.ff.com/us/built-in-usa-preview/) |
| NEURA Robotics | shipments_target | 5000000 robots | 2025-06-24 | [NEURA Robotics](https://neura-robotics.com/neura-robotics-launches-technological-revolution/) |
| AiMOGA | capacity | 15000 robots/year | 2025-12-09 | [Gasgoo, Chery/AiMOGA ceremony report](https://autonews.gasgoo.com/articles/other/cherys-aimoga-robotics-announces-commercial-breakthrough-70039855) |
| AiMOGA | shipments_period | 1000 robots | 2025-12-09 | [Gasgoo, Chery/AiMOGA ceremony report](https://autonews.gasgoo.com/articles/other/cherys-aimoga-robotics-announces-commercial-breakthrough-70039855) |
| Zerith Robotics | production_rate | 100 robots/month | 2026-04-09 | [Gasgoo](https://autonews.gasgoo.com/articles/icv/seeds-tsinghua-gen-z-geeks-launch-startup-raise-over-100-million-yuan-mass-produce-100-embodied-robots-2042244461344501761) |
| Rainbow | capacity | 900 robots/year | 2026-06-30 | [Rainbow Robotics half-year filing via Korea Exchange](https://kind.krx.co.kr/external/2026/08/14/002335/20260814008101/11012.htm) |
| Rainbow | capacity | approximately 120 robots/year | 2026-06-30 | [Rainbow Robotics half-year filing via Korea Exchange](https://kind.krx.co.kr/external/2026/08/14/002335/20260814008101/11012.htm) |
| Robotis | production_target | approximately 400 robots | 2026-10-15 | [Edaily](https://en.edaily.co.kr/news/eda202610155288/) |

## Validation and release boundary

24 company/news/CSP tests passed. CSP scan: 3,406 HTML files, zero issues. Public-data guard and site verification passed. Browser checks cover every one of the 37 profiles at 320, 390 and 1440 pixels with JavaScript enabled and disabled: 222 checks, plus exact claim/source links, directory coverage, no horizontal overflow and the existing PrimeBOT caveats. Source data does not alter robot specifications, deployments, paid access, API or MCP. A successful source write or local check does not establish publication; the mandatory close records green CI, Pages and independent production receipts after deployment.
