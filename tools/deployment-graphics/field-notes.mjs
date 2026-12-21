// Independent editorial review of the public documents linked in each note.
// These are keyed to existing public routes. Do not copy rows from the subscription data.
export const reviewedOn = '2026-12-21';
export const fieldNotes = {
  "agility-digit-schaeffler-cheraw": {
    "org": "Schaeffler",
    "model": "Agility Robotics · Digit",
    "site": "Cheraw, South Carolina",
    "tag": "One line, two tasks",
    "short": "Washer loading and transport",
    "finding": "Plant use confirmed. The dates and tasks explain the apparent discrepancy.",
    "title": "What does Digit actually move in Cheraw?",
    "lead": "Schaeffler describes a parts washer. A later account follows a basket from a stamping press to a conveyor. Agility links the two by describing the transfer of bearing components to a washing line. The precise handoff at the washer is still unclear.",
    "chart": {
      "type": "sequence",
      "caption": "Three accounts of the same production line",
      "steps": [
        [
          "Early 2025",
          "Washer",
          "Schaeffler dates the start of loading and unloading to early 2025.",
          1
        ],
        [
          "23 Apr 2026",
          "Heavy parts",
          "The CEO’s annual meeting report confirms transport at the Cheraw plant.",
          2
        ],
        [
          "24 Apr 2026",
          "Press to conveyor",
          "The Batch describes a 25 lb basket and a trip of about one minute.",
          3
        ]
      ],
      "note": "Dates refer to a stated start and two publications. They do not establish when the route changed."
    },
    "reading": "The catalogue dates the annual meeting report to 2026. Its cover narrows that to 23 April. The next day’s press account describes a transfer, consistent with work at the line. Agility reports over one million pounds moved here. Its separate estimate of about 25,000 totes and 98% accuracy covers multiple Schaeffler sites.",
    "next": "For a full shift, how many baskets reach the wash line on time, including charging, empty returns and resets?",
    "safety": "Verify the separation barrier, feed interlock and who authorises a restart after a jam.",
    "refs": [
      {
        "label": "Schaeffler · washer",
        "url": "https://schaeffler-tomorrow.com/en/article/welcome-aboard-robo"
      },
      {
        "label": "Schaeffler · AGM report",
        "url": "https://www.schaeffler.com/remotemedien/media/_shared_media_rwd/08_investor_relations/annual_general_meetings/2026_agm/2026_schaeffler_agm_report_klaus_rosenfeld_en.pdf"
      },
      {
        "label": "The Batch · basket route",
        "url": "https://www.deeplearning.ai/the-batch/agiliy-digits-humanoid-robots-fetch-and-carry-bins-at-a-schaeffler-auto-parts-factory-displacing-humans-into-higher-level-jobs"
      },
      {
        "label": "Agility · presentation, p. 15",
        "url": "https://www.sec.gov/Archives/edgar/data/2074973/000121390026107265/ea0307857-425_churchill11.htm"
      },
      {
        "label": "Agility · multi-site figures",
        "url": "https://www.sec.gov/Archives/edgar/data/2074973/000121390026118025/ea0311220-s1_agility.htm"
      }
    ],
    "group": "stage"
  },
  "figure-bmw-spartanburg-2024": {
    "org": "BMW Group",
    "site": "Spartanburg, South Carolina",
    "model": "Figure 02",
    "tag": "Two different trials",
    "short": "Trial and return to the plant",
    "finding": "Completed trial. BMW confirmed a separate pilot in 2025.",
    "title": "Did Figure 02 stay after the first trial?",
    "lead": "BMW says Figure 02 placed sheet metal in fixtures for the body shop. The several-week test ended. When BMW described it in August 2024, no Figure robots remained at the plant and there was no firm return date.",
    "chart": {
      "type": "sequence",
      "caption": "Two test periods with a break in between",
      "steps": [
        [
          "2024 trial",
          "Parts in fixtures",
          "BMW tested placement before the next assembly step.",
          1
        ],
        [
          "6–7 Aug 2024",
          "No robots on site",
          "The US and Spanish releases describe the same completed trial.",
          2,
          "open"
        ],
        [
          "2025 pilot",
          "A separate run",
          "Over ten months, Figure 02 moved more than 90,000 components in about 1,250 operating hours.",
          3
        ]
      ],
      "note": "The 2025 pilot supported production of more than 30,000 BMW X3 vehicles. Each vehicle involved many other production steps."
    },
    "reading": "The two entries from August record a successful test and uncertainty about what came next. BMW’s later report establishes a return in 2025. It supplies no basis for treating both periods as one continuous deployment.",
    "next": "How many parts passed fixture inspection on the first attempt per scheduled hour, including failed picks and downtime?",
    "safety": "Check how the fixture signals readiness and how the team isolates the cell when a part is misplaced.",
    "refs": [
      {
        "label": "BMW US · 6 Aug 2024",
        "url": "https://www.press.bmwgroup.com/usa/article/detail/T0444268EN_US/?forceSitePreference=DESKTOP"
      },
      {
        "label": "BMW · 7 Aug 2024",
        "url": "https://www.press.bmwgroup.com/latin-america-caribbean/article/detail/T0444315ES/prueba-exitosa-de-robots-humanoides-en-bmw-group-planta-spartanburg?language=es"
      },
      {
        "label": "BMW · 2025 pilot review",
        "url": "https://www.press.bmwgroup.com/global/article/attachment/T0455864EN/644966"
      }
    ],
    "related": [
      "figure-bmw-spartanburg-2025",
      "Open the separate 2025 pilot"
    ],
    "group": "stage"
  },
  "jrwest-multifunctional-railway-machinery": {
    "org": "JR-West",
    "site": "Japan",
    "model": "ZIZAI and two later designs",
    "tag": "Equipment generations",
    "short": "Rail maintenance by machine",
    "finding": "The original machine was in use. JR-West announced two further models.",
    "title": "Which railway machine was already in use?",
    "lead": "JR-West’s October 2026 release looks back at one working machine and gives start months for two other designs. Only one of the new designs has a humanoid upper body.",
    "chart": {
      "type": "sequence",
      "caption": "One original machine and two announced starts",
      "steps": [
        [
          "Jul 2024",
          "ZIZAI in the field",
          "JR-West reports use of its original vehicle-mounted system from July 2024.",
          1
        ],
        [
          "Oct 2026",
          "Heavy single arm",
          "Announced for heavy handling. The stated grip capacity is up to 120 kg.",
          2,
          "open"
        ],
        [
          "Nov 2026",
          "Production humanoid",
          "A smaller, lighter system with a longer boom for cutting vegetation beside tracks.",
          2,
          "open"
        ]
      ],
      "note": "Filled point = use reported by JR-West. Open points = start months in its announcement. Actual start dates for those two machines still need confirmation."
    },
    "reading": "JR-West gives a target of roughly 30% less labour for the work. The release provides no measured crew hours for comparable jobs. The single arm and the humanoid have different duties. Nothing here establishes a joint or fully autonomous operation.",
    "next": "For matched stretches of track, compare crew hours, isolation time and completed jobs by machine, including set-up and recovery.",
    "safety": "Request the operator’s records for electrical isolation, access at height, loss of control link and safe recovery.",
    "refs": [
      {
        "label": "JR-West · operator statement",
        "url": "https://prtimes.jp/main/html/rd/p/000002408.000095753.html"
      },
      {
        "label": "JR-West · release, p. 1",
        "url": "https://www.westjr.co.jp/press/article/2026/10/16/items/261016_00_press_takinoutetsudoujuki.pdf"
      },
      {
        "label": "JR-West · ZIZAI naming",
        "url": "https://www.westjr.co.jp/press/article/items/250630_00_press_TakinoutetudouJyuki_newname.pdf"
      },
      {
        "label": "JAF Mate · field account",
        "url": "https://jafmate.jp/car/sp_20250929_1198049.html"
      }
    ],
    "group": "stage"
  },
  "diligent-moxi-chla": {
    "org": "Children’s Hospital Los Angeles",
    "site": "Los Angeles, California",
    "model": "Diligent Robotics · Moxi",
    "tag": "Fleet and generation",
    "short": "Hospital deliveries by period",
    "finding": "Hospital deliveries confirmed. The local start of Moxi 2.0 remains uncertain.",
    "title": "Which deliveries belong to Moxi 2.0?",
    "lead": "CHLA began using Moxi in December 2022. The hospital described two robots taking medicines and pharmacy items between departments. In 2026 its innovation chief reported a larger fleet and a cumulative delivery total.",
    "chart": {
      "type": "milestones",
      "caption": "Cumulative deliveries reported by the hospital",
      "rows": [
        [
          "7 Jun 2023",
          2500,
          2,
          1
        ],
        [
          "17 Aug 2026",
          40000,
          3,
          3
        ]
      ],
      "note": "Each bar ends at the published lower bound. Counts accumulate from launch. Fleet sizes are snapshots and do not give robot-hours."
    },
    "reading": "Diligent named CHLA in its Moxi 2.0 rollout. In that same release the hospital reported more than 16,000 staff hours of transport avoided since Moxi arrived. The totals cover the programme. The release gives neither a local handover date nor a separate 2.0 result.",
    "next": "Can CHLA split logged trips by generation and route, with the time spent loading, waiting and resolving exceptions?",
    "safety": "Review custody of medicines, drawer access, failed deliveries and retention of corridor imagery.",
    "refs": [
      {
        "label": "CHLA · initial results",
        "url": "https://www.chla.org/blog/hospital-news/moxi-robot-delivering-meds-and-stealing-hearts"
      },
      {
        "label": "CHLA · staff follow-up",
        "url": "https://www.chla.org/blog/experts/care-innovation/internal-innovation-challenge-encourages-culture-hospital-ingenuity"
      },
      {
        "label": "Diligent · CHLA statement and rollout",
        "url": "https://www.diligentrobots.com/blog/diligent-robotics-a-serve-robotics-company-begins-rolling-out-moxi-20"
      }
    ],
    "group": "stage"
  },
  "galbot-meituan-ciftis-2024": {
    "org": "Meituan",
    "site": "CIFTIS, Beijing",
    "model": "Galbot · pharmacy demonstration",
    "tag": "Exhibition and retail",
    "short": "Simulated pharmacy orders",
    "finding": "Fair demonstration confirmed. The agreement alone does not establish retail service.",
    "title": "Was the robot filling real pharmacy orders?",
    "lead": "At the September 2024 services fair, visitors saw a pharmacy set inside Meituan’s stand. A simulated order triggered retrieval. The same article also describes a strategic agreement with Galbot.",
    "chart": {
      "type": "routes",
      "caption": "Two demonstrations at the exhibition stand",
      "rows": [
        [
          "Restocking",
          "Identify a gap",
          "Pick from a basket",
          "Place on shelf",
          1
        ],
        [
          "Simulated order",
          "Receive a request",
          "Find and grasp",
          "Hand over item",
          1
        ]
      ],
      "note": "The agreement covers retail, warehousing and logistics. It supplies no customer transaction count for the stand."
    },
    "reading": "The agreement leaves open whether a pharmacy was already using Galbot for live orders. Reporting from Hongcao Road in Shanghai in 2026 describes a separate pharmacy. Its results cannot be assigned to the Beijing demonstration.",
    "next": "At a named store, compare eligible orders with correct, complete handovers after pharmacist review and count every staff intervention.",
    "safety": "Check product verification, pharmacist authority, access to prescriptions and the response to an incorrect pick.",
    "refs": [
      {
        "label": "IT Home · 13 Sep 2024",
        "url": "https://www.ithome.com/0/795/720.htm"
      },
      {
        "label": "Jiguo via Sina · 2 Oct 2026",
        "url": "https://t.cj.sina.com.cn/articles/view/5286142904/13b1423b802701cvoy"
      }
    ],
    "related": [
      "galbot-g1-laobaixing-hongcao-shanghai-2026",
      "See the separate Shanghai pharmacy"
    ],
    "group": "stage"
  },
  "mitsubishi-estate-tokyo-agibot-hq-cargo-poc": {
    "org": "Mitsubishi Estate",
    "site": "Tokyo headquarters",
    "model": "AGIBOT · A3 Ultra and G2",
    "tag": "Office and logistics",
    "short": "Two robots at headquarters",
    "finding": "Office tests documented. The logistics facility is a later phase.",
    "title": "What did each robot demonstrate in Tokyo?",
    "lead": "Mitsubishi Estate began a handling study in November 2026. A report from its headquarters documents different tasks for the walking A3 Ultra and the wheeled G2.",
    "chart": {
      "type": "matrix",
      "caption": "Tasks identified in the office demonstration",
      "columns": [
        "Carry a document bag",
        "Push a cart",
        "Arrange bottles",
        "Hand over a bottle"
      ],
      "rows": [
        [
          "A3 Ultra",
          true,
          true,
          true,
          false
        ],
        [
          "G2",
          false,
          false,
          false,
          true
        ]
      ],
      "source": 2,
      "note": "A dot marks an action reported for that model. A dash means the account does not identify it. These observations cannot establish a capacity limit."
    },
    "reading": "The initial programme is scheduled to run from 16 November 2026 to late February 2027. Mitsubishi describes testing in working logistics facilities as a further step. The office evidence cannot establish dock throughput, handling of loaded trucks or a staffing reduction.",
    "next": "With the same load and route, how often does each robot finish within the dock window without a person taking over?",
    "safety": "Ask who authorises cart movement, how pedestrians can stop the run and how the team handles loss of communication.",
    "refs": [
      {
        "label": "Mitsubishi Estate · scope",
        "url": "https://www.mec.co.jp/news/detail/2026/12/02_mec261202_humanoidrobot"
      },
      {
        "label": "R.E.port · on-site account",
        "url": "https://www.re-port.net/article/news/0000083522/"
      },
      {
        "label": "Mitsubishi · test plan, pp. 1–2",
        "url": "https://www.mec.co.jp/news/mec261202_humanoidrobot/mec261202_humanoidrobot.pdf"
      }
    ],
    "group": "stage"
  },
  "agility-digit-gxo-spanx": {
    "org": "GXO · SPANX",
    "site": "Flowery Branch, Georgia",
    "model": "Agility Robotics · Digit",
    "tag": "Cumulative work",
    "short": "Totes transferred to conveyors",
    "finding": "Commercial service documented in Georgia. The latest count is cumulative.",
    "title": "How much work can GXO attribute to this site?",
    "lead": "Mobile robots bring totes to Digit. Digit transfers them to a conveyor, or sets them aside if the next station is full. GXO confirms a commercial deployment and a site-specific count.",
    "chart": {
      "type": "sequence",
      "caption": "One warehouse, one cumulative threshold",
      "steps": [
        [
          "Dec 2023",
          "Pilot at SPANX",
          "GXO identifies the customer facility in Flowery Branch.",
          1
        ],
        [
          "Jun 2024",
          "Commercial service",
          "GXO and Agility enter a multi-year robot service agreement.",
          2
        ],
        [
          "Nov 2025",
          ">100,000 totes",
          "Agility reports passing this cumulative milestone at Flowery Branch.",
          3
        ],
        [
          "Oct 2026",
          ">100,000 totes",
          "GXO confirms the same threshold. The release gives no new total above it.",
          4
        ]
      ],
      "note": "The last two points mark the same threshold. Adding the two figures would count earlier work twice."
    },
    "reading": "GXO also quotes over 65,000 operating hours across commercial operations and customer programmes. Dividing a Georgia tote count by those fleet hours would give a misleading rate. The North Carolina and Tennessee sites have their own planned starts.",
    "next": "What were the scheduled hours, successful transfers, productive minutes and assisted recoveries on this line over the same weeks?",
    "safety": "Check how people enter the transfer area, how a blocked conveyor stops the handoff and who clears a stalled tote.",
    "refs": [
      {
        "label": "GXO · pilot",
        "url": "https://gxo.com/news_article/gxo-conducting-industry-leading-pilot-of-human-centric-robot/"
      },
      {
        "label": "GXO · agreement",
        "url": "https://investors.gxo.com/node/9401/pdf"
      },
      {
        "label": "Agility · first milestone",
        "url": "https://www.agilityrobotics.com/content/digit-moves-over-100k-totes"
      },
      {
        "label": "GXO · 26 Oct 2026",
        "url": "https://gxo.com/news_article/gxo-and-agility-robotics-expand-partnership-to-accelerate-deployment-of-humanoids-in-u-s-operations/"
      },
      {
        "label": "Agility · tote flow",
        "url": "https://www.agilityrobotics.com/content/digits-next-steps"
      }
    ],
    "group": "operation"
  },
  "agibot-longcheer-nanchang-2026": {
    "org": "Longcheer",
    "site": "Nanchang, China",
    "model": "AGIBOT · G2",
    "tag": "Task success",
    "short": "Tablet testing and line output",
    "finding": "Longcheer confirms line work. Assembly and tablet testing have separate evidence.",
    "title": "What does a 99.99% success rate count?",
    "lead": "Eight G2 robots handled tablets at test stations during a six-day broadcast, 23–28 June 2026. Longcheer reports 64 hours of coverage. People supervised the line and handled exceptions.",
    "chart": {
      "type": "rounding",
      "caption": "Two counts from the same production line",
      "tasks": 64828,
      "output": 17625,
      "reported": 99.99,
      "decimals": 2,
      "source": 2,
      "note": "The percentage describes tasks. The separate output count cannot tell us how many tablets passed inspection or how many required rework."
    },
    "reading": "Longcheer reports uninterrupted production. Project staff told Jiemian that a conveyor failed to respond in time and one tablet was placed over another. A task exception can occur while the line keeps running. Longcheer later reported speaker-box assembly in December. That task needs its own results.",
    "next": "Ask for the task definition, failed attempts, interventions, battery changes and minutes lost, split by testing and assembly.",
    "safety": "Check how the robot detects an occupied station, how it responds to a missed signal and how operators authorise recovery.",
    "refs": [
      {
        "label": "Longcheer · coverage",
        "url": "https://www.longcheer.com/en/col76/281.html"
      },
      {
        "label": "AGIBOT · counters",
        "url": "https://www.agibot.com/article/231/detail/83.html"
      },
      {
        "label": "Jiemian · conveyor incident",
        "url": "https://m.jiemian.com/article/14641633.html"
      },
      {
        "label": "Longcheer · December update",
        "url": "https://www.longcheer.com/en/col76/303.html"
      }
    ],
    "group": "operation"
  },
  "diligent-moxi-northwestern-memorial": {
    "org": "Northwestern Memorial Hospital",
    "site": "Chicago, Illinois",
    "model": "Diligent Robotics · Moxi",
    "tag": "Hospital logistics",
    "short": "Errands and steps avoided",
    "finding": "Hospital use documented in 2023 and 2024. Current shift performance is unknown.",
    "title": "How much walking did the hospital report saving?",
    "lead": "In February 2023 the hospital described four Moxi robots doing errands for pharmacy and laboratory teams since December. Staff loaded the compartments. The robots carried supplies, medicines and samples between departments.",
    "chart": {
      "type": "fleet",
      "caption": "The hospital’s February 2023 snapshot",
      "groups": [
        [
          4,
          "robots in the fleet"
        ]
      ],
      "counts": [
        [
          800,
          "errands completed"
        ],
        [
          400000,
          "staff steps reportedly avoided"
        ]
      ],
      "source": 1,
      "note": "Both totals are lower bounds. Dividing them does not establish an average of 500 steps per errand. The hospital gives no shift count."
    },
    "reading": "Northwestern Medicine featured Moxi again in December 2024. The later appearance adds evidence of use but supplies no replacement count. Steps avoided measure walking. Converting that figure into staff hours would require route times and the effort of loading and collection.",
    "next": "For a sample of shifts, compare the time from request to receipt, late deliveries and staff minutes with the previous service.",
    "safety": "Check access to locked compartments, sample custody, elevator failures and the fallback for a time-sensitive delivery.",
    "refs": [
      {
        "label": "Northwestern · 14 Feb 2023",
        "url": "https://news.nm.org/moxi-the-robot-delivers-valentines-and-medications-to-staff-at-northwestern-memorial-hospital/"
      },
      {
        "label": "Northwestern · Dec 2024 video",
        "url": "https://www.linkedin.com/posts/northwestern-medicine_a-day-in-the-life-of-moxi-activity-7274045768468951040-m7tx"
      }
    ],
    "group": "operation"
  },
  "leju-kuavo-qianhai-shenzhen-2026": {
    "org": "Qianhai business park",
    "site": "Shenzhen, China",
    "model": "Leju · KUAVO",
    "tag": "Patrol coverage",
    "short": "Patrol routes and alerts",
    "finding": "Two months of patrols reported. Activity after the event remains unconfirmed.",
    "title": "How many alerts led to a confirmed problem?",
    "lead": "Longhua district describes routine patrols at a Qianhai business park around APEC 2026. Reported issues included smoking violations, accumulated rubbish and improper parking. The reports do not identify the park operator.",
    "chart": {
      "type": "fleet",
      "caption": "Patrol scale reported in November 2026",
      "groups": [
        [
          10,
          "KUAVO robots"
        ],
        [
          4,
          "designated routes"
        ]
      ],
      "counts": [
        [
          3000,
          "irregularities flagged over two months"
        ]
      ],
      "source": 1,
      "note": "Each dot counts one robot or route in its own row. How the fleet was assigned to routes and how many rounds it completed remain unknown."
    },
    "reading": "The figure counts detections. Repeat alerts, false alarms, missed issues and time to resolution are unreported. The media-centre performance described in the same coverage took place elsewhere. Continuing patrols after the event would require a later operating record.",
    "next": "How many planned rounds were completed without help, and how many distinct incidents did staff confirm and close after APEC?",
    "safety": "Review pedestrian encounters, manual takeover, retention of identifiable images and access to the alert history.",
    "refs": [
      {
        "label": "Longhua · route counts",
        "url": "https://www.szlhq.gov.cn/english/news/content/post_13079244.html"
      },
      {
        "label": "Longhua · incident categories",
        "url": "https://www.szlhq.gov.cn/bmxxgk/kjcxj/dtxx_124254/gzdt_124255/content/post_13073027.html"
      },
      {
        "label": "Huaxia Times via Eastmoney · Leju account",
        "url": "https://finance.eastmoney.com/a/202611203936009988.html"
      }
    ],
    "group": "operation"
  },
  "voyah-xiaolan-wuhan-golden-factory-2026": {
    "org": "VOYAH",
    "site": "Wuhan, China",
    "model": "Xiaolan · chassis inspection",
    "tag": "Cycle time and quality",
    "short": "Bolt checks inside the line window",
    "finding": "On-site inspection reported in December 2026. Defect detection needs validation.",
    "title": "Can Xiaolan check a chassis before the line moves?",
    "lead": "A reporter saw Xiaolan move under a vehicle on a mixed-model line. Cameras and lights on two arms imaged the bolts. Engineers could review the result on a screen. The account describes a visual check of bolt count, type and position.",
    "chart": {
      "type": "window",
      "caption": "One observed inspection against the station window",
      "threshold": 40,
      "limit": 87,
      "source": 1,
      "note": "The reporter describes just over 40 seconds. The open marker shows the threshold in that wording. The exact cycle time and the slowest cycles are unknown."
    },
    "reading": "The observed check fit the 87-second allowance. The published claim of 100% accuracy lacks a sample size and a count of known defects. Visual identification alone cannot verify tightening torque. The two reports describe the same visit.",
    "next": "Across vehicle models, record the 95th percentile of cycle time and compare missed defects and false alarms against an independent inspection.",
    "safety": "Verify vehicle immobilisation, permission to enter the inspection zone and what stops release when an image is missing.",
    "refs": [
      {
        "label": "Wuhan development zone · 14 Dec 2026",
        "url": "https://www.whkfq.gov.cn/xwzx/yw/kfqyw/qnxw/202612/t20261214_2893506.html"
      },
      {
        "label": "Wuhan city · 12 Dec 2026",
        "url": "https://www.wuhan.gov.cn/sy/whyw/202612/t20261212_2893263.shtml"
      }
    ],
    "group": "operation"
  },
  "moxi-medical-city-dallas": {
    "org": "Medical City",
    "site": "Dallas, Texas",
    "model": "Diligent Robotics · Moxi",
    "tag": "Time saved",
    "short": "Shift estimates and staff time",
    "finding": "Dallas deliveries documented in 2020. Current use remains unconfirmed.",
    "title": "How was the estimate of 1,667 hours calculated?",
    "lead": "In December 2020 an executive at the Heart and Spine hospitals in Dallas described roughly 50 to 75 tasks per shift. Moxi transported protective equipment, lab samples and items left for patients. The nursing report covers a wider programme.",
    "chart": {
      "type": "sensitivity",
      "caption": "Estimated staff hours across the programme",
      "tasks": 10000,
      "minutes": 10,
      "scenarios": [
        5,
        10,
        15
      ],
      "source": 2,
      "note": "The report names Denton and Heart & Spine. Only the middle assumption comes from the nursing report. The other rows illustrate sensitivity to time saved per task."
    },
    "reading": "Medical City multiplied a task count by an assumed saving. The report does not allocate those tasks to individual hospitals or measure net hours after handoffs. The sources establish use in 2020. They leave the current Dallas service unconfirmed.",
    "next": "Can the hospital supply recent shift logs by site and timed comparisons that include loading, collection and exceptions?",
    "safety": "Review sample containment, cleaning between routes, access logs and the manual fallback for delayed deliveries.",
    "refs": [
      {
        "label": "KXAN · executive interview",
        "url": "https://www.diligentrobots.com/press/kxanaustin-dec2020"
      },
      {
        "label": "Medical City · nursing report, PDF p. 13",
        "url": "https://hcah-p-001-delivery.stylelabs.cloud/api/public/content/NursingAnnualReport2020?v=3313c633"
      },
      {
        "label": "Diligent · programme milestone",
        "url": "https://www.diligentrobots.com/blog/10000-tasks"
      }
    ],
    "group": "operation"
  }
};
