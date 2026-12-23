// Dated editorial assessments of public material. Row references are one-based in each case.
export const pilotDate = '2026-12-21';
export const pilots = {
  "bd-atlas-hmgma-rmac-2026": {
    "org": "Hyundai Motor Group",
    "model": "Boston Dynamics · Atlas",
    "site": "HMGMA, Georgia, US",
    "short": "Parts sequencing",
    "group": "rate",
    "finding": "Atlas filled the right slots on 98% of part sequences. Some completions needed human help.",
    "title": "How much help did Atlas need to finish a sequence?",
    "chart": {
      "type": "percent",
      "caption": "One week of parts sequencing in a test area at Hyundai’s Georgia plant",
      "rows": [
        {
          "ref": 1,
          "value": "98%",
          "label": "Part sequences completed",
          "detail": "The right part reached its assigned slot. A person could prompt Atlas and the sequence could still count as complete.",
          "amount": 98
        },
        {
          "ref": 1,
          "value": "9.5%",
          "label": "Intervention rate",
          "detail": "Boston Dynamics reports about one intervention every 20 minutes. Most were natural-language prompts.",
          "amount": 9.5
        }
      ]
    },
    "limit": "Atlas read orders, scanned barcodes and placed parts. Boston Dynamics says Atlas was still too slow for production and aims to roughly double its speed. The two rates overlap because assisted completions count towards the 98%. The figures do not tell us how often Atlas finished without help.",
    "next": "Match every prompt, reset and completion to a part ID. Count complete dollies delivered in order and on time per scheduled hour.",
    "safety": "Check who can issue prompts, how damaged parts are isolated and what happens after a dropped part.",
    "gap": "Complete dollies on time without help",
    "measure": {
      "kind": "task",
      "exampleRow": 1
    },
    "refs": [
      {
        "label": "Boston Dynamics · Actions and Agents for Long-Horizon Work · 16 Dec 2026",
        "url": "https://bostondynamics.com/blog/actions-and-agents-for-long-horizon-work/"
      },
      {
        "label": "Boston Dynamics · 2026-09-21",
        "url": "https://bostondynamics.com/news/boston-dynamics-opens-robotics-metaplant-application-center-to-train-humanoid-robots-for-manufacturing-tasks/"
      }
    ]
  },
  "wandercraft-calvin-renault-douai": {
    "org": "Renault",
    "model": "Wandercraft · Calvin",
    "site": "Douai, France",
    "short": "Tyres to the conveyor",
    "group": "rate",
    "finding": "Calvin carried pairs of tyres at Douai under supervision. The published figures come from different accounts.",
    "title": "What does one trip to the conveyor count?",
    "chart": {
      "type": "figures",
      "caption": "Load, pace and error reports at Douai",
      "rows": [
        {
          "ref": 1,
          "value": "≈30 kg",
          "label": "Combined load",
          "detail": "Renault describes two tyres carried together."
        },
        {
          "ref": 2,
          "value": "4 tyres/min",
          "label": "Reported pace",
          "detail": "Journal du Geek describes this pace over several hours. It gives no shift log."
        },
        {
          "ref": 3,
          "value": "≤2 in 1,000",
          "label": "Reported errors",
          "detail": "Le Journal de l’Automobile reports a ceiling per 1,000 operations. It does not define an operation."
        },
        {
          "ref": 4,
          "value": "1–2 nights",
          "label": "Weekly test schedule",
          "detail": "La Libre saw the night shift and described operator supervision."
        }
      ]
    },
    "limit": "The sources count tyres, trips and operations differently. A pair of tyres cannot automatically be counted as two successful cycles. The reported pace does not establish a shift average.",
    "next": "Time each round trip by tyre size. Count correctly placed pairs, restarts and operator minutes through an entire shift.",
    "safety": "Review dropped loads, pedestrian access and the procedure for clearing a blocked conveyor.",
    "gap": "Correct pairs over a full shift",
    "measure": {
      "kind": "task",
      "exampleRow": 2
    },
    "refs": [
      {
        "label": "Renault Group · 2026-06-26",
        "url": "https://www.renaultgroup.com/en/magazine/technology/calvin-a-new-generation-robot-is-born/"
      },
      {
        "label": "Journal du Geek · 2026-06-14",
        "url": "https://www.journaldugeek.com/2026/06/14/chez-renault-le-robot-calvin-commence-sa-carriere-en-portant-des-pneus/"
      },
      {
        "label": "Le Journal de l'Automobile · 2026-06-10",
        "url": "https://journalauto.com/constructeurs/avec-calvin-renault-ouvre-ses-usines-aux-robots-pilotes-par-lia/"
      },
      {
        "label": "La Libre · 2026-06-14",
        "url": "https://www.lalibre.be/economie/entreprises-startup/2026/06/14/calvin-le-petit-nouveau-de-la-famille-renault-notre-but-ce-nest-pas-de-faire-des-videos-youtube-de-robots-qui-courent-un-marathon-CNVJH2FSUNGKJPBFQGEABS4SAU/"
      }
    ]
  },
  "hexagon-aeon-bmw-leipzig-2025": {
    "org": "BMW Leipzig",
    "model": "Hexagon · AEON",
    "site": "Leipzig, Germany",
    "short": "From training to the line",
    "group": "task",
    "finding": "BMW tested AEON in Leipzig. Hexagon separates initial production work from later battery assembly.",
    "title": "Which activities had reached the factory floor?",
    "chart": {
      "type": "timeline",
      "caption": "What the sources establish at each date",
      "rows": [
        {
          "ref": 1,
          "value": "Dec 2025",
          "label": "First factory test",
          "detail": "BMW dates an initial visit to the plant to December."
        },
        {
          "ref": 2,
          "value": "12 Jun 2026",
          "label": "Pilot in progress",
          "detail": "Autohaus reports testing in the plant, including scanning vehicle bodies for defects."
        },
        {
          "ref": 3,
          "value": "15 Jun 2026",
          "label": "Battery work still in training",
          "detail": "Hexagon says battery assembly activities would move from its training facility to the factory later."
        }
      ]
    },
    "limit": "The same pilot can include a live task and a second task still being learned. The announcements give no yield for accepted high-voltage assemblies.",
    "next": "Obtain dated station records by task. Check fixture acceptance and rework for each battery component against the previous process.",
    "safety": "Confirm access controls and isolation procedures at the battery station separately from the scanning area.",
    "gap": "Accepted battery assemblies",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "BMW Group · 2026-02-27",
        "url": "https://www.bmwgroup.com/en/news/general/2026/humanoid-robot-in-leipzig.html"
      },
      {
        "label": "Autohaus · 2026-06-12",
        "url": "https://www.autohaus.de/nachrichten/autohersteller/einmal-lernen-ueberall-koennen-bmw-treibt-robotik-offensive-voran-3814402"
      },
      {
        "label": "Hexagon Robotics · 2026-06-15",
        "url": "https://robotics.hexagon.com/new-milestone-with-bmw-group-industrial-humanoid-deployment/"
      }
    ]
  },
  "figure-bmw-spartanburg-2025": {
    "org": "BMW Spartanburg",
    "model": "Figure · 02",
    "site": "Spartanburg, South Carolina, US",
    "short": "Sheet metal in welding fixtures",
    "group": "scale",
    "finding": "Figure 02 loaded sheet metal for the X3. BMW gives two time windows for the project and its contribution to production.",
    "title": "What can BMW attribute to the robot?",
    "chart": {
      "type": "figures",
      "caption": "Work handled and production supported",
      "rows": [
        {
          "ref": 1,
          "value": "90,000+",
          "label": "Parts loaded",
          "detail": "Figure counts sheet-metal parts placed into fixtures for welding."
        },
        {
          "ref": 1,
          "value": "1,250+ h",
          "label": "Robot runtime",
          "detail": "Figure describes an eleven-month deployment with ten-hour weekday shifts."
        },
        {
          "ref": 2,
          "value": ">30,000",
          "label": "X3 vehicles supported",
          "detail": "BMW reports ten months of production support. Other stations performed the rest of the vehicle build."
        }
      ]
    },
    "limit": "BMW’s June release mentions both an eleven-month deployment and ten months supporting production. The dates do not settle the gap. Figure targeted 84 seconds per cycle, over 99% correct placements and zero manual resets per shift. The totals cannot show how often it met all three.",
    "next": "Compare identical weeks using fixture logs. A cycle passes only if all three pieces are accepted on time. Show missed cycles and staff resets.",
    "safety": "Verify the fixture interlock, the handling of sharp edges and the procedure for taking back control after a missed placement.",
    "gap": "Shifts meeting all three targets",
    "measure": {
      "kind": "task",
      "exampleRow": 1
    },
    "related": [
      [
        "figure03-bmw-hall52-2026",
        "Sequencing parts"
      ]
    ],
    "refs": [
      {
        "label": "Figure · 2025-11-19",
        "url": "https://www.figure.ai/news/production-at-bmw"
      },
      {
        "label": "BMW Group · 2026-02-27",
        "url": "https://www.bmwgroup.com/en/news/general/2026/humanoid-robot-in-leipzig.html"
      },
      {
        "label": "BMW Group · 2026-06-25",
        "url": "https://newsroom.bmwgroup.com/global/bmw-group-advances-the-use-of-physical-ai-in-production-with-figure-03-project-in-spartanburg"
      }
    ]
  },
  "lg-cloid-clarksville-laundry-poc": {
    "org": "LG Electronics",
    "model": "LG · CLOiD",
    "site": "Clarksville, Tennessee, US",
    "short": "Washer assembly",
    "group": "task",
    "finding": "LG tested CLOiD on a washing-machine line. Each operation has a different acceptance test.",
    "title": "What did CLOiD actually handle?",
    "chart": {
      "type": "lanes",
      "caption": "Two factory tasks and one software claim",
      "rows": [
        {
          "ref": 1,
          "value": "Top plate",
          "label": "Carry the panel",
          "detail": "LG describes lifting and transporting a washer top panel. A correct handoff would require a damage check."
        },
        {
          "ref": 1,
          "value": "Drain pump",
          "label": "Orient and load",
          "detail": "The Korean release identifies two linked actions. Orientation alone does not establish a correct fit."
        },
        {
          "ref": 2,
          "value": "VLA software",
          "label": "Scope of certification",
          "detail": "LG identifies the vision-language-action software as the subject of its UL 3115 announcement."
        }
      ]
    },
    "limit": "LG describes a proof of concept in manufacturing. These sources provide no count of accepted units, evidence of unsupervised household work or safety approval for the entire station.",
    "next": "Record first-pass installation, surface damage, staff corrections and cycle times separately for panels and pumps.",
    "safety": "Identify the tested software version, the physical safeguards at each handoff and who approves a restart after an update.",
    "gap": "Correct fits without damage",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "LG Electronics · 2026-11-16",
        "url": "https://www.lge.co.kr/story/newsroom/236240"
      },
      {
        "label": "LG Electronics · 2026-12-14",
        "url": "https://www.lg.com/global/newsroom/news/corporate/lg-electronics-earns-world-s-first-ul-3115-certification-for-rob/"
      },
      {
        "label": "LG Electronics · 2026-11-16",
        "url": "https://www.lg.com/global/newsroom/news/home-appliance-solution/lg-electronics-tennessee-plant-surpasses-10-million-units-in-laundry-appliance-production/"
      }
    ]
  },
  "humanoid-sap-martur-2025": {
    "org": "Martur Fompak",
    "model": "Humanoid · HMND 01 Alpha Wheeled",
    "site": "Automotive seating plant",
    "short": "From SAP orders to tote movements",
    "group": "scale",
    "finding": "SAP reports 400 daily line feeds. Two publications use the same fivefold figure for different measures.",
    "title": "How much work reached the production line?",
    "chart": {
      "type": "figures",
      "caption": "What each figure measures",
      "rows": [
        {
          "ref": 1,
          "value": "3 types",
          "label": "Totes in the trial",
          "detail": "Humanoid describes moving boxes from a pallet to a trolley, testing three tote types with an 8 kg dual-arm limit."
        },
        {
          "ref": 2,
          "value": "400/day",
          "label": "Line feeds",
          "detail": "SAP reports this count for the production process. It gives no per-robot split."
        },
        {
          "ref": 2,
          "value": "Up to 5×",
          "label": "Mass-production target",
          "detail": "SAP’s May release describes a future efficiency target."
        },
        {
          "ref": 3,
          "value": "Up to 5×",
          "label": "Early results in a separate account",
          "detail": "SAP also describes early improvements in throughput and work-order completion."
        }
      ]
    },
    "limit": "SAP describes a process that combines humanoids with autonomous mobile robots. Its reports use different measures and time frames. The movement count alone cannot show a fivefold change without the earlier workload, staffing and hours.",
    "next": "Join SAP order IDs to the correct tote, receiving scan and closing event. Publish matched counts, duplicates, missed orders and elapsed time.",
    "safety": "Check order permissions, duplicate commands and safe recovery after a network interruption or incorrect pick.",
    "gap": "Change in output per staffed hour",
    "measure": {
      "kind": "context",
      "exampleRow": 2,
      "scope": "Mixed robot fleet"
    },
    "refs": [
      {
        "label": "Humanoid · 2026-03-30",
        "url": "https://thehumanoid.ai/hmnd-01-alpha-goes-to-work-humanoid-completes-automotive-manufacturing-logistics-poc-with-sap-and-martur-fompak/"
      },
      {
        "label": "SAP Global · 2026-05-20",
        "url": "https://news.sap.com/2026/05/martur-fompak-international-throughput-efficiency-intelligent-robotics-joule-embodied-ai/"
      },
      {
        "label": "SAP · 2026-06-18",
        "url": "https://news.sap.com/2025/11/sap-physical-ai-partnerships-new-robotics-pilots/"
      },
      {
        "label": "SAP Netherlands · 2026-05-20",
        "url": "https://news.sap.com/netherlands/?p=15355"
      }
    ]
  },
  "apptronik-mercedes-berlin-kecskemet": {
    "org": "Mercedes-Benz",
    "model": "Apptronik · Apollo and Apollo 2",
    "site": "Berlin and Kecskemét",
    "short": "Training versus line tests",
    "group": "rate",
    "finding": "Berlin documented operator-led training. A later Apollo 2 test covered two production sites, only one of them in this record.",
    "title": "Can either plant claim 96% success?",
    "chart": {
      "type": "percent",
      "caption": "Google DeepMind’s bracket-kitting test",
      "rows": [
        {
          "ref": 1,
          "value": "96%",
          "label": "Pilot-level result",
          "detail": "Google DeepMind names Kecskemét and Sindelfingen. It reports one figure for picking and packing brackets into sequence.",
          "amount": 96
        },
        {
          "ref": 2,
          "value": "Berlin",
          "label": "Operator training",
          "detail": "Mercedes-Benz describes teleoperation and augmented reality for teaching Apollo in Berlin."
        },
        {
          "ref": 3,
          "value": "Kecskemét",
          "label": "Hungarian trials",
          "detail": "Reuters names the Hungarian plant alongside Berlin. The later Apollo 2 trial also names this site."
        }
      ]
    },
    "limit": "The 96% result cannot be assigned separately to Berlin or Kecskemét. Sindelfingen has its own entry. The robot generation and test conditions changed.",
    "next": "Request attempts, correct kits, corrections and task times by plant, robot version and control mode.",
    "safety": "Check handover between training and autonomous control, remote access permissions and protection of staff recordings.",
    "gap": "Results by plant and robot generation",
    "measure": {
      "kind": "context",
      "exampleRow": 1,
      "scope": "Two plants"
    },
    "related": [
      [
        "apptronik-apollo2-mercedes-sindelfingen-2026",
        "Bracket kitting"
      ]
    ],
    "refs": [
      {
        "label": "Google DeepMind · 2026-11-10",
        "url": "https://deepmind.google/blog/gemini-robotics-2-5-accelerates-real-world-physical-intelligence/"
      },
      {
        "label": "Mercedes-Benz Group · 2025-03-18",
        "url": "https://group.mercedes-benz.com/company/production/production-network/mbdfc-humanoid-robots.html"
      },
      {
        "label": "Reuters (syndicated by The Star) · 2025-03-18",
        "url": "https://www.thestar.com.my/tech/tech-news/2025/03/18/mercedes-benz-takes-stake-in-robotics-maker-apptronik-tests-robots-in-factories"
      }
    ]
  },
  "ubtech-walker-s2-airbus-2026": {
    "org": "Airbus",
    "model": "UBTECH · Walker S2",
    "site": "Aerospace manufacturing",
    "short": "Scope of the concept test",
    "group": "claim",
    "finding": "Airbus confirmed early concept testing. Public accounts differ on how far that testing had spread.",
    "title": "Did a named aircraft station complete a task?",
    "chart": {
      "type": "timeline",
      "caption": "Two accounts of the Airbus trial",
      "rows": [
        {
          "ref": 1,
          "value": "20 Jan 2026",
          "label": "Trade press",
          "detail": "Solutions Numériques describes experiments at several sites. The account gives no accepted production batch."
        },
        {
          "ref": 2,
          "value": "21 Jan 2026",
          "label": "Airbus response",
          "detail": "Airbus told ingenieur.de that the partnership was at a very early concept-testing stage."
        }
      ]
    },
    "limit": "The reports establish interest and testing. Public evidence here does not identify a specific aircraft operation, a named station or a quality sign-off. A purchase alone cannot answer those questions.",
    "next": "Ask the plant for the task specification, dated test record, rejected work and the person who released each part.",
    "safety": "Review tool and part traceability, access to drawings and who approves work before it enters the production flow.",
    "gap": "An accepted aircraft production task",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "Solutions Numériques · 2026-01-20",
        "url": "https://www.solutions-numeriques.com/?p=244322"
      },
      {
        "label": "ingenieur.de · 2026-01-21",
        "url": "https://www.ingenieur.de/technik/fachbereiche/automation/chinesische-ubtech-humanoiden-bei-airbus-im-einsatz/"
      }
    ]
  },
  "agility-digit-amazon-rd": {
    "org": "Amazon",
    "model": "Agility Robotics · Digit",
    "site": "South of Seattle, US",
    "short": "Empty tote return",
    "group": "task",
    "finding": "Amazon picked a job that starts after the merchandise has left the container.",
    "title": "What did Digit move?",
    "chart": {
      "type": "flow",
      "caption": "Where the robot fits in the return loop",
      "rows": [
        {
          "ref": 1,
          "value": "Empty",
          "label": "Inventory removed",
          "detail": "A picker has already emptied the tote. This test starts downstream of order picking."
        },
        {
          "ref": 1,
          "value": "Collect",
          "label": "Tote recycling",
          "detail": "Amazon identified collecting empty containers at its robotics R&D site as the first use case."
        },
        {
          "ref": 2,
          "value": "Stack",
          "label": "Bin handling",
          "detail": "Agility co-founder Jonathan Hurst describes Digit 4 moving and stacking bins in the Amazon test."
        }
      ]
    },
    "limit": "TechCrunch reported in April 2024 that those pilots had ended. The accounts give no sustained return rate or evidence of routine staffing at a fulfilment centre.",
    "next": "Count accepted stacks and damaged totes per hour with uneven arrivals, nested totes and blocked drop zones.",
    "safety": "Check stack stability and the stop and restart procedure when a picker enters the route.",
    "gap": "Empty totes returned per hour",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "Amazon · 2023-10-18",
        "url": "https://www.aboutamazon.com/news/operations/amazon-introduces-new-robotics-solutions"
      },
      {
        "label": "IEEE Spectrum · 2026-10-19",
        "url": "https://spectrum.ieee.org/agility-robotics-digit-5-redesign"
      },
      {
        "label": "TechCrunch · 2024-04-04",
        "url": "https://techcrunch.com/2024/04/04/agility-robotics-lays-off-some-staff-amid-commercialization-focus/"
      }
    ]
  },
  "enchanted-mirokai-aphp": {
    "org": "AP-HP · Hôpital Broca",
    "model": "Enchanted Tools · Miroki",
    "site": "Paris, France",
    "short": "Hospital support",
    "group": "task",
    "finding": "Staff at Broca have explored both moving equipment and helping psychologists run workshops.",
    "title": "Which hospital tasks have been observed?",
    "chart": {
      "type": "timeline",
      "caption": "Reports from Broca in publication order",
      "rows": [
        {
          "ref": 1,
          "value": "2023",
          "label": "Getting acquainted",
          "detail": "A medical journal describes the robots getting used to the hospital, its patients and staff."
        },
        {
          "ref": 2,
          "value": "Feb 2025",
          "label": "Equipment transport",
          "detail": "A report describes testing logistics support at Broca. It gives no delivery times."
        },
        {
          "ref": 3,
          "value": "Oct 2026",
          "label": "Memory workshops",
          "detail": "Le Parisien describes Miroki assisting psychologists in cognitive stimulation sessions."
        }
      ]
    },
    "limit": "A supervised session establishes participation. It cannot tell us whether memory improved or nurses gained time. Broca Living Lab describes the TREES project as a way to evaluate these robots in hospital conditions.",
    "next": "Measure completed deliveries and staff minutes separately. For workshops compare participation and a predefined outcome against equivalent clinician-led sessions.",
    "safety": "Document consent, withdrawal, what the robot records and who can stop an interaction.",
    "gap": "Benefit to patients or staff time saved",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "Le Quotidien du Médecin · 2023-10-02",
        "url": "https://www.lequotidiendumedecin.fr/hopital/des-robots-pour-remplacer-les-soignants-le-dr-jerome-marty-ufml-s-ne-marche-pas"
      },
      {
        "label": "L'Essentiel de l'Éco · 2025-02-17",
        "url": "https://lessentieldeleco.fr/1179-mirokai-le-robot-francais-deploye-a-lhopital/"
      },
      {
        "label": "Le Parisien · 2026-10-15",
        "url": "https://www.leparisien.fr/sciences/il-est-trop-mignon-a-lhopital-ce-robot-aide-les-patients-ages-a-stimuler-leur-memoire-15-10-2026-KUTDNHKDYBA4TEIBXVXYCHP2WQ.php"
      },
      {
        "label": "Broca Living Lab · TREES",
        "url": "https://fr.linkedin.com/posts/broca-living-lab_trees-miroki-activity-7431284990526676992--7yo"
      }
    ]
  },
  "agibot-asd-retail-network-2026": {
    "org": "ASD",
    "model": "AGIBOT · X2",
    "site": "China · including Shanghai",
    "short": "Retail sales advice",
    "group": "scale",
    "finding": "The store test generated sales figures. It still leaves the contribution of the robot open.",
    "title": "How much of the sales change can we attribute to X2?",
    "chart": {
      "type": "figures",
      "caption": "Reported scale and results of the three-day campaign",
      "rows": [
        {
          "ref": 1,
          "value": "100 stores",
          "label": "Retail footprint",
          "detail": "AGIBOT reports 100 robots across the network."
        },
        {
          "ref": 2,
          "value": "≈ CNY 2.23m",
          "label": "Sales over three days",
          "detail": "Shanghai Observer reports this total and describes a visit to the ASD counter at RT-Mart Kangqiao."
        },
        {
          "ref": 2,
          "value": "+39%",
          "label": "Average sales change",
          "detail": "The newspaper reports an average increase across stores. It gives no matched group here."
        }
      ]
    },
    "limit": "Seeing X2 advise a shopper is direct evidence at one counter. Promotions, staff and customer traffic could explain some of the sales change.",
    "next": "Compare conversion and gross margin per visitor at matched stores with the same offers. Rotate X2 across stores and record staff help.",
    "safety": "Check shopper notice, deletion of recordings and who approves product and price advice.",
    "gap": "Incremental sales attributable to X2",
    "measure": {
      "kind": "context",
      "exampleRow": 2,
      "scope": "Store sales"
    },
    "refs": [
      {
        "label": "AGIBOT · 2026-09-28",
        "url": "https://www.agibot.com/article/231/detail/124.html"
      },
      {
        "label": "Shanghai Observer, republished by Eastmoney · 2026-10-02",
        "url": "https://finance.eastmoney.com/a/202610023888305415.html"
      },
      {
        "label": "The Beijing News, company-information section, reprinting Rizhao News · 2026-10-10",
        "url": "https://www.bjnews.com.cn/detail/1791604431129704.html"
      }
    ]
  },
  "figure03-bmw-hall52-2026": {
    "org": "BMW Group",
    "model": "Figure · 03",
    "site": "Spartanburg, US · Hall 52",
    "short": "Sequencing parts",
    "group": "task",
    "finding": "Figure showed a new logistics task in Hall 52 after the earlier body-shop trial.",
    "title": "Where does Figure 03 hand off to another vehicle?",
    "chart": {
      "type": "flow",
      "caption": "BMW’s proposed route and Figure’s first demonstration",
      "rows": [
        {
          "ref": 1,
          "value": "Bulk bin",
          "label": "Retrieve parts",
          "detail": "BMW describes parts arriving unsorted in large containers."
        },
        {
          "ref": 2,
          "value": "Trolley",
          "label": "Arrange in order",
          "detail": "Figure reports its first demonstration of sequencing parts for assembly."
        },
        {
          "ref": 1,
          "value": "Tugger train",
          "label": "Supply the line",
          "detail": "BMW assigns onward delivery of the filled trolleys to a separate vehicle."
        }
      ]
    },
    "limit": "The demonstration covers a step in line supply. The body-shop hours and volumes belonged to Figure 02 and cannot establish Figure 03 throughput.",
    "next": "Count correctly sequenced trolleys ready before each departure. Include missing parts, late carts and manual corrections.",
    "safety": "Verify when the tugger may move and how staff isolate an obstructed trolley.",
    "gap": "Correct trolleys ready before departure",
    "measure": {
      "kind": "other"
    },
    "related": [
      [
        "figure-bmw-spartanburg-2025",
        "Sheet metal in welding fixtures"
      ]
    ],
    "refs": [
      {
        "label": "BMW Group · 2026-06-25",
        "url": "https://newsroom.bmwgroup.com/global/bmw-group-advances-the-use-of-physical-ai-in-production-with-figure-03-project-in-spartanburg"
      },
      {
        "label": "Figure AI · 2026-06-30",
        "url": "https://www.figure.ai/news/f-03-at-bmw"
      }
    ]
  },
  "xhumanoid-foton-cummins-beijing": {
    "org": "Foton Cummins",
    "model": "X-Humanoid · Tian Yi 2.0 and Tien Kung 2.0",
    "site": "Changping, Beijing, China",
    "short": "Two box transfers",
    "group": "rate",
    "finding": "A factory visit produced two timings for different box-handling jobs.",
    "title": "Do the two timings measure the same work?",
    "chart": {
      "type": "figures",
      "caption": "What the reporter timed at the engine plant",
      "rows": [
        {
          "ref": 1,
          "value": "<4 min",
          "label": "Tian Yi · six boxes",
          "detail": "The robot put six returnable boxes onto shelves."
        },
        {
          "ref": 1,
          "value": "≈1½ min",
          "label": "Tien Kung · one box",
          "detail": "The biped moved a single box. Travel and end positions can change the cycle."
        },
        {
          "ref": 2,
          "value": "8–12 kg",
          "label": "Tian Yi · load context",
          "detail": "The manufacturer relays a reported weight range for shelving. The same load is not established for both runs."
        }
      ]
    },
    "limit": "A January supplier account described line work. An August factory visit identified tests outside normal production. Shift records would help resolve the difference. Comparing the timings as a speed ranking would mix two different jobs.",
    "next": "Repeat identical starts, loads, routes and finishes. Publish accepted boxes per scheduled hour, including returns and resets.",
    "safety": "Test load retention on a stop and define where staff can retrieve a fallen box.",
    "gap": "Output under matching conditions",
    "measure": {
      "kind": "task",
      "exampleRow": 1
    },
    "refs": [
      {
        "label": "STAR Market Daily, cls.cn · 2026-08-31",
        "url": "https://www.cls.cn/detail/2469139"
      },
      {
        "label": "X-Humanoid · 2026-09-11",
        "url": "https://www.x-humanoid.com/news-view-328.html"
      },
      {
        "label": "Robotics Business News (X-Humanoid CES release) · 2026-01-09",
        "url": "https://www.roboticsbusinessnews.com/news/19/2270/x-humanoid-showcases-fully-autonomous-embodied-tien-kung-robots-at-ces-2026.html"
      }
    ]
  },
  "agibot-genie-g2-jcet-lingang": {
    "org": "JCET",
    "model": "AGIBOT · Genie G2",
    "site": "Lingang, Shanghai, China",
    "short": "Chip test trays",
    "group": "rate",
    "finding": "G2 handled trays on a connected chip test line. One very precise percentage needs a denominator.",
    "title": "How much reliability does the tray trial establish?",
    "chart": {
      "type": "figures",
      "caption": "Supplier figures for one chip handling trial",
      "rows": [
        {
          "ref": 1,
          "value": "<25 s",
          "label": "Single cycle",
          "detail": "A handling time does not include every delay between trays."
        },
        {
          "ref": 1,
          "value": "Up to 99.999%",
          "label": "Task success",
          "detail": "The supplier gives a peak figure without a count of attempts, failures or retries."
        },
        {
          "ref": 1,
          "value": "0.7 mm",
          "label": "Placement precision",
          "detail": "A distance describes placement. It says nothing about the share of good chips."
        }
      ]
    },
    "limit": "The local authority describes integration with existing production systems. Without run length and fault logs we cannot estimate sustained reliability or chip yield.",
    "next": "Request consecutive cycles, first-pass failures, retries, chipped parts and misrouted trays by lot, including changeovers.",
    "safety": "Verify machine interlocks, electrostatic controls and who can change the destination of a tested lot.",
    "gap": "Attempts behind the peak percentage",
    "measure": {
      "kind": "task",
      "exampleRow": 1
    },
    "refs": [
      {
        "label": "AGIBOT · 2026-11-28",
        "url": "https://www.agibot.com.cn/news/article-nwygky"
      },
      {
        "label": "Shanghai Municipal Government · 2026-12-04",
        "url": "https://english.shanghai.gov.cn/en-Latest-WhatsNew/20261204/59dfaad1c4ae4ed3b96f3bea62738847.html"
      },
      {
        "label": "Securities Daily, republished by Eastmoney · 2026-11-24",
        "url": "https://finance.eastmoney.com/a/202611243938690461.html"
      }
    ]
  },
  "robros-lotte-global-logistics-2026": {
    "org": "Lotte Global Logistics",
    "model": "ROBROS · IGRIS-C",
    "site": "South Korea · including Jincheon",
    "short": "Garment packing",
    "group": "task",
    "finding": "A reporter saw a person operate IGRIS-C during packing. A later account covers an earlier trial.",
    "title": "Who controlled the robot during packing?",
    "chart": {
      "type": "lanes",
      "caption": "Read the control mode alongside each account",
      "rows": [
        {
          "ref": 1,
          "value": "Test",
          "label": "Research programme",
          "detail": "Lotte named IGRIS-C and its university partners in a logistics project."
        },
        {
          "ref": 2,
          "value": "Remote",
          "label": "Packing demonstration",
          "detail": "A site report describes a human controlling garment bagging and button operation while collecting training data."
        },
        {
          "ref": 3,
          "value": "Unspecified",
          "label": "Jincheon account",
          "detail": "In October 2026 Lotte described picking and bagging the previous year. That passage gives neither the exact model nor its control mode.",
          "variant": "gap"
        }
      ]
    },
    "limit": "A later publication date does not establish a transition to autonomous packing. The wider set of planned processes has separate acceptance criteria.",
    "next": "Track sealed, correctly labelled orders per staffed hour. Separate autonomous runs, remote guidance and manual recovery by garment type.",
    "safety": "Verify remote operator permissions and the packing machine’s stop response if the connection drops.",
    "gap": "Bags packed without remote help",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "Byline Network · 2026-01-14",
        "url": "https://byline.network/2026/01/14_9128737/"
      },
      {
        "label": "ZDNET Korea · 2026-01-29",
        "url": "https://zdnet.co.kr/view/?no=20260129112257"
      },
      {
        "label": "Lotte Global Logistics · 2026-10-07",
        "url": "https://www.lotteglogis.com/mobile/company/pr/view?field=&no=PR2026100724546&page=1&query=&type=PR"
      }
    ]
  },
  "hexagon-aeon-pilatus-pilot-2025": {
    "org": "Pilatus Aircraft",
    "model": "Hexagon Robotics · AEON",
    "site": "Stans, Switzerland",
    "short": "Aircraft assembly inspection",
    "group": "task",
    "finding": "Pilatus is evaluating a second check on component assembly inside its hangars.",
    "title": "What would AEON have to detect?",
    "chart": {
      "type": "flow",
      "caption": "The inspection example described by Pilatus",
      "rows": [
        {
          "ref": 1,
          "value": "Locate",
          "label": "Find the assembly",
          "detail": "Pilatus gives a PC-24 sidewall as an example of a destination."
        },
        {
          "ref": 1,
          "value": "Identify",
          "label": "Check the component",
          "detail": "AEON would check which part a worker installed."
        },
        {
          "ref": 1,
          "value": "Position",
          "label": "Verify the location",
          "detail": "The correct part also has to be in the specified place."
        }
      ]
    },
    "limit": "Pilatus describes development still under way. A trial on final assembly does not establish defect detection performance or authority to release an aircraft.",
    "next": "Use blinded samples with known wrong, missing and misplaced parts. Report misses by severity, false alarms and repeat inspection time.",
    "safety": "Retain the inspector’s sign-off and protect images, drawing versions and the audit trail for each assembly.",
    "gap": "Missed and falsely flagged defects",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "Pilatus Aircraft Ltd · 2026-10-01",
        "url": "https://www.pilatus-aircraft.com/en/news/pilatus-tests-a-humanoid-robot"
      },
      {
        "label": "Defence Industry Europe · 2026-11-05",
        "url": "https://defence-industry.eu/pilatus-aircraft-tests-aeon-humanoid-robot-to-inspect-aircraft-parts-on-its-final-assembly-line/"
      }
    ]
  },
  "ubtech-walker-s2-rossmann-burgwedel-2026": {
    "org": "ROSSMANN",
    "model": "UBTECH · Walker S2",
    "site": "Burgwedel, Germany",
    "short": "Warehouse availability",
    "group": "claim",
    "finding": "A robot can work inside a real warehouse while remaining separate from its daily orders.",
    "title": "Did Walker S2 meet the availability requirement?",
    "chart": {
      "type": "threshold",
      "caption": "The buyer’s criterion and the evidence to date",
      "rows": [
        {
          "ref": 1,
          "value": "Well above 95%",
          "label": "Desired availability",
          "detail": "The head of logistics described an ideal condition for permanent use.",
          "variant": "target"
        },
        {
          "ref": 1,
          "value": "Undisclosed",
          "label": "Availability observed",
          "detail": "The test ran in a protected area separate from regular operations. The interview supplies no availability log.",
          "variant": "gap"
        },
        {
          "ref": 2,
          "value": "Sorting",
          "label": "Supplier account",
          "detail": "UBTECH describes handling and sorting in the warehouse without reporting scheduled and available hours."
        }
      ]
    },
    "limit": "ROSSMANN received the robot in March for a pilot. The location and the supplier’s account are compatible with an isolated trial. They cannot establish production availability.",
    "next": "Define scheduled time with the operator and count charging, service, blocked routes and resets before calculating availability.",
    "safety": "Obtain a site assessment for mixed traffic before taking the robot outside the test area.",
    "gap": "Availability over scheduled hours",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "LOGISTIK HEUTE · 2026-05-13",
        "url": "https://logistik-heute.de/news/nachgefragt-bei-hendrik-van-duuren-rossmann-humanoide-roboter-sind-heute-keine-plug-and-play-systeme-261747.html"
      },
      {
        "label": "UBTECH Robotics · 2026-07-13",
        "url": "https://www.ubtrobot.com/en/about/news/826574022332485"
      },
      {
        "label": "Dirk Rossmann GmbH · 2026-03-26",
        "url": "https://unternehmen.rossmann.de/presse/pressemeldung/rossmann-testet-ersten-humanoiden-roboter.html"
      }
    ]
  },
  "humanoid-siemens-erlangen-2026": {
    "org": "Siemens",
    "model": "Humanoid · HMND 01 Alpha Wheeled",
    "site": "Erlangen, Germany",
    "short": "Factory tote moves",
    "group": "rate",
    "finding": "A two-week trial covered two crate sizes. Siemens and its supplier timed different things.",
    "title": "How long did the robot work without help?",
    "chart": {
      "type": "figures",
      "caption": "Four measures from the same electronics factory",
      "rows": [
        {
          "ref": 1,
          "value": "60 / h",
          "label": "Tote moves",
          "detail": "Siemens reports a handling rate during the test."
        },
        {
          "ref": 1,
          "value": ">90%",
          "label": "Pick-and-place success",
          "detail": "This counts successful handling attempts."
        },
        {
          "ref": 1,
          "value": ">8 h",
          "label": "Uptime",
          "detail": "Being available over the day need not mean continuous task execution."
        },
        {
          "ref": 2,
          "value": ">30 min",
          "label": "Continuous autonomy",
          "detail": "Humanoid separately reports a stretch of autonomous work."
        }
      ]
    },
    "limit": "An uninterrupted stretch is a lower bound for that run. Multiplying the rate by uptime would assume the same load and speed throughout the day.",
    "next": "Reconcile tote IDs with the clock for each shift. Report good moves per scheduled hour and the distribution of time between interventions.",
    "safety": "Check emergency stops around moving crates and authorisation for remote recovery.",
    "gap": "Accepted moves per scheduled hour",
    "measure": {
      "kind": "task",
      "exampleRow": 1
    },
    "refs": [
      {
        "label": "Siemens · 2026-04-16",
        "url": "https://press.siemens.com/jp/en/pressrelease/pr-20260416"
      },
      {
        "label": "Humanoid · 2026-01-15",
        "url": "https://thehumanoid.ai/humanoid-and-siemens-completed-a-proof-of-concept-to-test-humanoidrobots-in-industrial-logistics/"
      },
      {
        "label": "Siemens · 2026-06-24",
        "url": "https://news.siemens.com/en-us/humanoids-loading-crates-robot-dogs-sniffing-out-gas-leaks/"
      }
    ]
  },
  "xiaomi-ev-factory-side-cover-sorting": {
    "org": "Xiaomi",
    "model": "Xiaomi · full-size humanoid",
    "site": "EV final assembly, China",
    "short": "Console side covers",
    "group": "rate",
    "finding": "Two July percentages describe separate workstations. The later shift report adds duration.",
    "title": "Which success rate belongs to side covers?",
    "chart": {
      "type": "percent",
      "caption": "Success by task in July 2026 and a separate November update",
      "rows": [
        {
          "ref": 1,
          "value": "90%",
          "label": "Side-cover sorting",
          "detail": "The factory system supplies the required variant and rack position.",
          "amount": 90
        },
        {
          "ref": 1,
          "value": "98%",
          "label": "Self-tapping nut loading",
          "detail": "A different station carried out the two-sided loading task.",
          "amount": 98
        },
        {
          "ref": 2,
          "value": "8 h",
          "label": "Side-cover shift",
          "detail": "November coverage describes an uninterrupted shift. It supplies no replacement success rate here."
        }
      ]
    },
    "limit": "The 98% figure cannot be used to revise the sorting result. A full shift alone does not say how many covers arrived in the wrong slot.",
    "next": "For every requested variant, reconcile first-pass placements, corrections and missed deadlines over full shifts.",
    "safety": "Check stale work orders, misrouted parts and how staff pause sorting while replacing a rack.",
    "gap": "Correct slots over the eight-hour run",
    "measure": {
      "kind": "task",
      "exampleRow": 1
    },
    "refs": [
      {
        "label": "Southern Finance (sfccn.com) · 2026-07-14",
        "url": "https://www.sfccn.com/2026/7-14/0NMDE1MjJfMjE4MjE0NA.html"
      },
      {
        "label": "21st Century Business Herald · 2026-11-03",
        "url": "https://m.21jingji.com/article/20261103/herald/22bfaf01899281b16e504782539bcf81.html"
      }
    ]
  },
  "ubtech-zeekr-5g-factory": {
    "org": "ZEEKR · Geely",
    "model": "UBTECH · Walker S Lite and Walker S1",
    "site": "ZEEKR 5G Smart Factory, China",
    "short": "Handling and inspection",
    "group": "rate",
    "finding": "The first robot moved material boxes. The later inspection result measures a different skill.",
    "title": "What changed between the two generations?",
    "chart": {
      "type": "lanes",
      "caption": "Separate benchmarks at the same factory",
      "rows": [
        {
          "ref": 1,
          "value": "21 days",
          "label": "S Lite · training",
          "detail": "In 2024 the robot practised handling totes with people at an inbound loading station."
        },
        {
          "ref": 2,
          "value": "≈20%",
          "label": "S Lite · relative efficiency",
          "detail": "The account compares handling efficiency with human work and describes QR markers for positioning."
        },
        {
          "ref": 3,
          "value": "Dozens",
          "label": "S1 · group training",
          "detail": "UBTECH describes multi-robot training across production areas in 2025."
        },
        {
          "ref": 2,
          "value": ">99%",
          "label": "S1 · inspection accuracy",
          "detail": "The later figure covers checking badges and lights."
        }
      ]
    },
    "limit": "Efficiency relative to a worker and inspection accuracy have different denominators. They cannot form a performance trend.",
    "next": "Repeat the same route with each robot. For inspection, report false accepts and false rejects on independently labelled vehicles.",
    "safety": "Check marker loss during carrying and how a disputed inspection is escalated to a person.",
    "gap": "Like-for-like progress across versions",
    "measure": {
      "kind": "task",
      "exampleRow": 4
    },
    "refs": [
      {
        "label": "Gasgoo · 2024-08-05",
        "url": "https://autonews.gasgoo.com/articles/news/ubtech-robotics-geely-mae-co-deploy-humanoid-robots-in-automotive-manufacturing-70034109"
      },
      {
        "label": "People's Daily · 2025-04-23",
        "url": "https://www.peopleapp.com/column/30048868900-500006217869"
      },
      {
        "label": "UBTECH (PR Newswire) · 2025-03-03",
        "url": "https://www.prnewswire.com/news-releases/unleashing-swarm-intelligence-ubtech-pioneers-the-worlds-first-multi-humanoid-robot-collaborative-training-in-multi-task-multi-scenario-settings-at-zeekr-302389793.html"
      },
      {
        "label": "CnEVPost · 2024-08-05",
        "url": "https://cnevpost.com/2024/08/05/zeekr-piloting-use-humanoid-robots-in-factory/"
      }
    ]
  },
  "ubtech-walker-s1-foxconn-longhua": {
    "org": "Foxconn",
    "model": "UBTECH · Walker S1",
    "site": "Longhua, Shenzhen, China",
    "short": "Logistics training",
    "group": "scale",
    "finding": "Foxconn’s first reported test involved carrying goods at Longhua.",
    "title": "Which phase actually took place?",
    "chart": {
      "type": "lanes",
      "caption": "Where the evidence places Walker S1",
      "rows": [
        {
          "ref": 1,
          "value": "2 months",
          "label": "Longhua training",
          "detail": "January 2025 coverage describes a completed period of logistics training."
        },
        {
          "ref": 2,
          "value": "Apr 2025",
          "label": "First phase reported",
          "detail": "UBTECH describes carrying work in the first phase. It does not publish accepted loads per shift."
        },
        {
          "ref": 1,
          "value": "Proposed",
          "label": "Zhengzhou phase",
          "detail": "The January account identifies a vehicle plant as the intended next location.",
          "variant": "plan"
        }
      ]
    },
    "limit": "The two months describe elapsed training time. They give no exposure hours, intervention count or proof of a second factory rollout.",
    "next": "Request loaded and empty journeys, distance, failed transfers and staffed hours for Longhua and a separate commissioning record for Zhengzhou.",
    "safety": "Check shared crossings and how a robot with a load stops when its route changes.",
    "gap": "Productive hours and second-site acceptance",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "ITHome · 2025-01-15",
        "url": "https://www.ithome.com/0/824/748.htm"
      },
      {
        "label": "UBTECH Robotics · 2025-04-30",
        "url": "https://www.hkexnews.hk/listedco/listconews/sehk/2025/0430/2025043002530.pdf"
      }
    ]
  },
  "casbot-fujian-xinbai-putian": {
    "org": "Fujian Xinbai Sports",
    "model": "CASBOT · W2 and PA model",
    "site": "Putian, China",
    "short": "Shoe production",
    "group": "rate",
    "finding": "CASBOT tested sole feeding with W2. The two published cycle times cover stamping and pressing.",
    "title": "Can either timing be assigned to W2?",
    "chart": {
      "type": "lanes",
      "caption": "October 2026 validation by process and unit",
      "rows": [
        {
          "ref": 1,
          "value": "7 s",
          "label": "Stamp one outsole",
          "detail": "Gasgoo reports this time for stamping during validation of the PA perception-to-action model."
        },
        {
          "ref": 1,
          "value": "18 s",
          "label": "Press one pair",
          "detail": "Pressing uses a pair as its unit. The operation and denominator both change."
        },
        {
          "ref": 2,
          "value": "Unreported",
          "label": "W2 · feed soles",
          "detail": "The Chinese account describes a small feeding test. It gives no cycle time for the wheeled robot.",
          "variant": "gap"
        }
      ]
    },
    "limit": "Jushen Home names Xinbai for the PA model work in Putian. It describes the W2 feeding test separately. The exact station and its timing still need confirmation.",
    "next": "Time accepted feeds by size and orientation, including double feeds, changeovers, rejects and downstream waiting.",
    "safety": "Verify the feed permissive and the procedure for clearing a jam before the press can restart.",
    "gap": "Cycle time for W2 feeding",
    "measure": {
      "kind": "context",
      "exampleRow": 1,
      "scope": "Different operation"
    },
    "refs": [
      {
        "label": "Gasgoo · 2026-10-28",
        "url": "https://autonews.gasgoo.com/articles/news/seeds-with-400-million-yuan-in-shoemaking-orders-in-hand-casbot-closes-hundreds-of-millions-of-yuan-a-round-2115419892739874817"
      },
      {
        "label": "Jushen Home · 2026-10-27",
        "url": "https://www.jushenhome.com/news/2134"
      }
    ]
  },
  "apptronik-gxo-robot-park": {
    "org": "GXO Logistics",
    "model": "Apptronik · Apollo",
    "site": "Robot Park, US",
    "short": "Training coverage",
    "group": "scale",
    "finding": "The partners describe a broad evaluation programme at Apptronik’s training facility.",
    "title": "How many tasks passed an acceptance test?",
    "chart": {
      "type": "figures",
      "caption": "What the task count covers",
      "rows": [
        {
          "ref": 1,
          "value": ">50",
          "label": "Logistics tasks in scope",
          "detail": "GXO describes data collection and live autonomous evaluations across this range."
        },
        {
          "ref": 2,
          "value": "Robot Park",
          "label": "Training setting",
          "detail": "Apptronik describes the workflows for gathering examples and their use at customers including GXO."
        },
        {
          "ref": 1,
          "value": "Unreported",
          "label": "Tasks meeting a threshold",
          "detail": "The partners do not give a task-by-task pass list for this facility.",
          "variant": "gap"
        }
      ]
    },
    "limit": "Breadth of training does not measure reliability in customer warehouses. GXO’s separate small-goods pilot has a different setting and denominator.",
    "next": "For each task, separate training examples from unseen test orders. Publish attempts, completions without help and transfer results at customer sites.",
    "safety": "Check permission to reuse warehouse footage and separation between demonstrated actions and approved production commands.",
    "gap": "Tasks meeting a defined pass mark",
    "measure": {
      "kind": "other"
    },
    "related": [
      [
        "apptronik-gxo-lab-2024",
        "Initial feasibility study"
      ],
      [
        "apptronik-gxo-us-pilot-2026",
        "Small consumer goods"
      ]
    ],
    "refs": [
      {
        "label": "GXO Logistics · 2026-11-12",
        "url": "https://gxo.com/news_article/gxo-apptronik-expand-humanoid-robotics-partnership/"
      },
      {
        "label": "Apptronik · 2026-06-30",
        "url": "https://apptronik.com/news-collection/welcome-to-robot-park-where-apptroniks-apollo-goes-to-work"
      }
    ]
  },
  "reflex-gxo-raas-pilot": {
    "org": "GXO Logistics",
    "model": "Reflex Robotics · Reflex",
    "site": "Sportswear fulfilment",
    "short": "Empty carton removal",
    "group": "task",
    "finding": "A later account identifies a specific handoff between a mobile robot and Reflex.",
    "title": "Which part of fulfilment did Reflex handle?",
    "chart": {
      "type": "lanes",
      "caption": "The April 2025 account and the earlier pilot agreement",
      "rows": [
        {
          "ref": 1,
          "value": "Locus",
          "label": "Source vehicle",
          "detail": "A mobile unit arrives with empty corrugated boxes."
        },
        {
          "ref": 1,
          "value": "Reflex",
          "label": "Move empties",
          "detail": "Reporting places Reflex at the transfer of the empty cartons at a sportswear customer."
        },
        {
          "ref": 2,
          "value": "Scope",
          "label": "Earlier pilot agreement",
          "detail": "GXO had announced a service agreement to pilot Reflex in a Fortune 100 retailer’s operation."
        }
      ]
    },
    "limit": "The customer names are not public here. The two descriptions alone cannot establish one continuous contract or the volume of outbound orders.",
    "next": "Match vehicle arrivals to cartons cleared and minutes of queueing. Separate human assists and damaged boxes by site.",
    "safety": "Check the interlock that keeps the mobile unit still during transfer and the response to collapsed cartons.",
    "gap": "Cartons cleared without queueing",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "Yahoo News · 2025-04-08",
        "url": "https://www.yahoo.com/news/gxo-follows-amazon-playbook-tests-210345002.html"
      },
      {
        "label": "GXO Logistics · 2024-09-18",
        "url": "https://gxo.com/news_article/gxo-partners-with-reflex-robotics-to-deploy-new-warehouse-automation/"
      }
    ]
  },
  "ubtech-hitachi-elevator-2026": {
    "org": "Hitachi Elevator",
    "model": "UBTECH · Walker S2",
    "site": "China · factory and Shanghai exhibition",
    "short": "Elevator workshop logistics",
    "group": "task",
    "finding": "Hitachi confirms development on its manufacturing floor. Visitors saw a recreation of a workshop task.",
    "title": "Which evidence comes from the factory?",
    "chart": {
      "type": "lanes",
      "caption": "Three accounts, two settings",
      "rows": [
        {
          "ref": 1,
          "value": "Supplier",
          "label": "On-site trial",
          "detail": "UBTECH reports testing Walker S2 in Hitachi manufacturing environments."
        },
        {
          "ref": 2,
          "value": "Factory",
          "label": "Joint development",
          "detail": "Hitachi describes work with its research team and UBTECH at an elevator manufacturing site."
        },
        {
          "ref": 3,
          "value": "Exhibition",
          "label": "Moving a tote",
          "detail": "A reporter saw a transfer at the Shanghai import expo based on a workshop operation."
        }
      ]
    },
    "limit": "The trade-show transfer makes the task visible. It cannot establish the factory route, frequency or labour saved.",
    "next": "Request consecutive workshop journeys with weights, distances, queues and human recoveries, recorded separately from rehearsals.",
    "safety": "Review interactions with forklift traffic and permissions to move a tote between work orders.",
    "gap": "Transfer rate on the shop floor",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "UBTECH · 2026-07-13",
        "url": "https://www.ubtrobot.com/en/about/news/826577556529221"
      },
      {
        "label": "Hitachi China · 2026-11-06",
        "url": "https://www.hitachi.com.cn/press/news/2026/1106_a.html"
      },
      {
        "label": "Time Weekly via Sina Finance · 2026-11-07",
        "url": "https://finance.sina.cn/stock/jdts/2026-11-07/detail-inixxqmu7996327.d.html"
      }
    ]
  },
  "xhumanoid-lining-shoe-testing": {
    "org": "Li-Ning Sports Science Laboratory",
    "model": "X-Humanoid · Tien Kung",
    "site": "Beijing, China",
    "short": "Running shoe tests",
    "group": "task",
    "finding": "The robot is a test instrument here. Its usefulness depends on how well it reproduces the loads that runners create.",
    "title": "Can a repeated stride predict shoe performance?",
    "chart": {
      "type": "timeline",
      "caption": "From a running demonstration to product testing",
      "rows": [
        {
          "ref": 1,
          "value": "Jul 2025",
          "label": "Run in a named shoe",
          "detail": "The joint lab launch featured Tien Kung running in Li-Ning’s Red Rabbit 8 Pro."
        },
        {
          "ref": 2,
          "value": "11 Sep 2025",
          "label": "Start of product trials",
          "detail": "Li-Ning reported starting shoe trials at its research centre."
        },
        {
          "ref": 2,
          "value": "Readouts",
          "label": "Cushioning and rebound",
          "detail": "The team describes collecting impact absorption and rebound measurements."
        }
      ]
    },
    "limit": "Repeated movement can support controlled comparisons. The reports give no agreement limits between the robot, a reference rig and human runners.",
    "next": "Compare force curves and repeatability across shoes, speeds and wear stages against a calibrated rig and human reference data.",
    "safety": "Verify safe stopping at running speed and separate any identifiable human gait recordings.",
    "gap": "Agreement with real runner loads",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "Beijing E-Town · 2025-07-15",
        "url": "https://www.ncsti.gov.cn/kjdt/scyq/bjjjjskfq/jkdt/202507/t20250715_210018.html"
      },
      {
        "label": "China Daily · 2025-09-17",
        "url": "https://www.chinadaily.com.cn/a/202509/17/WS68ca0c56a3108622abca1278.html"
      },
      {
        "label": "Robotics Business News (X-Humanoid CES release) · 2026-01-09",
        "url": "https://www.roboticsbusinessnews.com/news/19/2270/x-humanoid-showcases-fully-autonomous-embodied-tien-kung-robots-at-ces-2026.html"
      }
    ]
  },
  "ubtech-cruzr-s2-loxxess-bor-2026": {
    "org": "LOXXESS",
    "model": "UBTECH · Cruzr S2",
    "site": "Bor, Czechia",
    "short": "Pallet building",
    "group": "task",
    "finding": "LOXXESS assigns stacking and pallet transport to two different robots.",
    "title": "Which steps belong to the humanoid?",
    "chart": {
      "type": "flow",
      "caption": "Handoffs at the Bor warehouse",
      "rows": [
        {
          "ref": 1,
          "value": "MP2000",
          "label": "Bring an empty pallet",
          "detail": "A PUDU mobile robot supplies the pallet to the station."
        },
        {
          "ref": 1,
          "value": "Cruzr S2",
          "label": "Stack filled containers",
          "detail": "The wheeled humanoid collects small loaded carriers at the transfer point and builds the stack."
        },
        {
          "ref": 1,
          "value": "MP2000",
          "label": "Move to dispatch",
          "detail": "The mobile robot returns to take the loaded pallet away."
        }
      ]
    },
    "limit": "The operator confirms testing. A completed pallet depends on container arrivals and vehicle availability as well as stacking speed.",
    "next": "Log accepted layers per hour, stack corrections and time waiting for each mobile-robot handoff.",
    "safety": "Test pallet alignment and make departure conditional on the arm and people clearing the shared space.",
    "gap": "Accepted layers and handoff delays",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "LOXXESS · 2026-12-08",
        "url": "https://www.loxxess.com/en/press-releases/loxxess-is-testing-humanoid-robotics-for-palletizing-tasks/"
      },
      {
        "label": "MM LOGISTIK · 2026-12-08",
        "url": "https://www.mm-logistik.vogel.de/loxxess-testet-humanoiden-roboter-palettierung-bor-a-a734da8291eb5c361f5b2cb6fa9fb376/"
      }
    ]
  },
  "engineai-t800-luxshare-suzhou": {
    "org": "Luxshare Precision",
    "model": "EngineAI · T800",
    "site": "Suzhou, China",
    "short": "Material handling and sorting",
    "group": "claim",
    "finding": "EngineAI describes joint development inside a customer factory. Investment and operating evidence answer different questions.",
    "title": "What has the site trial established?",
    "chart": {
      "type": "lanes",
      "caption": "Evidence by source and purpose",
      "rows": [
        {
          "ref": 1,
          "value": "Funding",
          "label": "Commercial relationship",
          "detail": "Financial reporting identifies Luxshare as a co-lead investor in EngineAI."
        },
        {
          "ref": 2,
          "value": "Handling",
          "label": "Factory pilot",
          "detail": "EngineAI’s founder places T800 at the Suzhou factory for material movement."
        },
        {
          "ref": 2,
          "value": "Sorting",
          "label": "Joint development",
          "detail": "The same account describes product sorting while the partners debug the system."
        }
      ]
    },
    "limit": "The investor relationship gives context. The supplier interview gives neither customer acceptance nor a measured sorting result.",
    "next": "Request a customer-signed run by part family with wrong destinations, missed transfers, intervention time and the software version.",
    "safety": "Review who may change sorting rules while debugging and how suspect batches are quarantined.",
    "gap": "Customer acceptance by part family",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "Nandu Bay Finance, via Eastmoney · 2026-04-10",
        "url": "https://finance.eastmoney.com/a/202604103701024515.html"
      },
      {
        "label": "China.com · 2026-08-24",
        "url": "https://finance.china.com/TMT/13004688/20260824/49694480.html"
      }
    ]
  },
  "bigwave-biped-korea-auto-parts-validation": {
    "org": "Automotive parts supplier",
    "model": "Bigwave Robotics · unnamed biped",
    "site": "South Korea",
    "short": "Machine tending",
    "group": "task",
    "finding": "The strongest evidence concerns coordination with a machine as well as walking between two work areas.",
    "title": "What triggers each transfer?",
    "chart": {
      "type": "flow",
      "caption": "The machine cycle reported by Bigwave",
      "rows": [
        {
          "ref": 1,
          "value": "Signal",
          "label": "Synchronise with the machine",
          "detail": "The robot exchanges work signals with the straightening machine’s programmable controller."
        },
        {
          "ref": 1,
          "value": "Load",
          "label": "Feed the machine",
          "detail": "The input step follows the existing equipment sequence."
        },
        {
          "ref": 2,
          "value": "≈10 m",
          "label": "Walk and unload",
          "detail": "The biped walks to the machine outlet and stacks the finished engine parts on a cart."
        }
      ]
    },
    "limit": "Both accounts come from Bigwave. They describe a connected cycle at an unnamed plant. Walking distance alone cannot predict finished parts per hour. The robot model is also undisclosed.",
    "next": "Time repeated cycles from ready signal to next ready signal, including the return walk, cart changes and machine waiting.",
    "safety": "Validate a safe stop on loss of the machine signal and restrict who can authorise a restart.",
    "gap": "Time to return ready for the next part",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "Bigwave Robotics · 2026-11-24",
        "url": "https://us.bigwaverobotics.com/investors/news/RKGuvR96jlmIkTbVccTq"
      },
      {
        "label": "Bigwave Robotics · Korean edition · 2026-11-26",
        "url": "https://www.myrobotsolution.com/contents/marosol-story/OglbELmrz9HkB0vpm8O4"
      }
    ]
  },
  "agibot-g2-xuhui-retail-trial-2026": {
    "org": "Xuhui convenience store",
    "model": "AGIBOT · G2",
    "site": "Shanghai, China",
    "short": "24-hour store trial",
    "group": "scale",
    "finding": "AGIBOT reports 1,730 completed tasks across six robots in 24 hours. Customer interactions accounted for the largest share.",
    "title": "What filled a day in the shop?",
    "chart": {
      "type": "bars",
      "caption": "Reported completions across the six robots, 2–3 November 2026",
      "robotTest": {
        "passed": 4,
        "tested": 6,
        "totalTasks": 1730,
        "source": 1
      },
      "rows": [
        {
          "ref": 1,
          "value": "683",
          "label": "Customer interactions",
          "detail": "Help given to shoppers.",
          "amount": 683
        },
        {
          "ref": 1,
          "value": "369",
          "label": "Pickups and deliveries",
          "detail": "Products collected or delivered.",
          "amount": 369
        },
        {
          "ref": 1,
          "value": "277",
          "label": "Shelf work",
          "detail": "Inspections and restocking combined.",
          "amount": 277
        },
        {
          "ref": 1,
          "value": "147",
          "label": "Coffee orders",
          "detail": "Beverage service.",
          "amount": 147
        },
        {
          "ref": 1,
          "value": "128",
          "label": "Tables cleaned",
          "detail": "Recorded cleaning tasks.",
          "amount": 128
        },
        {
          "ref": 1,
          "value": "126",
          "label": "Breakfasts",
          "detail": "Breakfast servings.",
          "amount": 126
        }
      ]
    },
    "limit": "AGIBOT says four of six robots passed a multi-criterion test. That fraction counts robots. The 1,730 completions mix tasks of different lengths and omit the denominator of attempts.",
    "next": "Report attempts, first-pass completions, staff minutes and time per task type and robot, including the two that missed the criteria.",
    "safety": "Review hot-liquid handling, customer consent and who can access recordings of shoppers.",
    "gap": "Attempts and human assistance by task",
    "measure": {
      "kind": "task",
      "exampleRow": 1
    },
    "refs": [
      {
        "label": "AGIBOT · 2026-11-06",
        "url": "https://www.agibot.com/news/newsroom/post-134"
      },
      {
        "label": "AGIBOT China · 2026-11-09",
        "url": "https://www.agibot.com.cn/news/company/post-265"
      }
    ]
  },
  "fourier-grx-perkeso": {
    "org": "PERKESO",
    "model": "Fourier · GRx series",
    "site": "Rehabilitation centre, Malaysia",
    "short": "Rehabilitation support",
    "group": "claim",
    "finding": "A contract for several rehabilitation systems and an opening-day exercise demonstrate different things.",
    "title": "What did the humanoid itself do?",
    "chart": {
      "type": "lanes",
      "caption": "Separate the purchase from the demonstration",
      "rows": [
        {
          "ref": 1,
          "value": "Bundle",
          "label": "Contract scope",
          "detail": "Yicai lists GRx alongside RehabHub and MetaMotus Galileo in the equipment package."
        },
        {
          "ref": 2,
          "value": "Exercise",
          "label": "Live demonstration",
          "detail": "Opening coverage describes GRx performing fitness routines."
        },
        {
          "ref": 2,
          "value": "Research",
          "label": "Occupational therapy",
          "detail": "The report presents support for therapy as a possible application."
        }
      ]
    },
    "limit": "The contract total cannot be assigned to GRx. A public exercise cannot establish patient exposure, adherence or clinical benefit.",
    "next": "Document supervised GRx sessions separately from the other devices. Compare completion, therapist time and a predefined patient outcome with usual care.",
    "safety": "Check clinical supervision, voluntary participation, patient data access and stop criteria for fatigue or discomfort.",
    "gap": "Patient outcomes specific to GRx",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "Yicai Global · 2026-06-17",
        "url": "https://www.yicaiglobal.com/news/fouriers-humanoid-robots-other-smart-devices-enter-new-perkeso-rehabilitation-center-in-malaysia"
      },
      {
        "label": "Science and Technology Daily · 2026-06-23",
        "url": "https://www.stdaily.com/web/English/2026-06/23/content_535983.html"
      }
    ]
  },
  "hexagon-aeon-schaeffler-pilot-2025": {
    "org": "Schaeffler",
    "model": "Hexagon Robotics · AEON",
    "site": "Multi-machine production station",
    "short": "Machine loading and inspection",
    "group": "task",
    "finding": "Hexagon describes a completed 2025 trial on real production equipment.",
    "title": "How much of the machine cycle did AEON cover?",
    "chart": {
      "type": "flow",
      "caption": "Tasks reported in the joint production pilot",
      "rows": [
        {
          "ref": 1,
          "value": "Load",
          "label": "Present components",
          "detail": "AEON fed parts at a station serving multiple machines."
        },
        {
          "ref": 1,
          "value": "Unload",
          "label": "Remove parts",
          "detail": "The robot also retrieved processed components."
        },
        {
          "ref": 1,
          "value": "Inspect",
          "label": "Check parts",
          "detail": "Hexagon includes inspection in the pilot scope without a defect table."
        }
      ]
    },
    "limit": "The original partnership announcement preceded this retrospective account. Completing a pilot does not establish how many machines one robot can sustain or how many defects it misses.",
    "next": "Measure machine idle minutes per shift, accepted parts and missed defects against a blinded reference check.",
    "safety": "Verify door and machine-state interlocks independently of quality inspection and retain human release authority.",
    "gap": "Machine waiting time and missed defects",
    "measure": {
      "kind": "other"
    },
    "related": [
      [
        "hexagon-aeon-schaeffler-erlangen-gym-2026",
        "Learning before deployment"
      ],
      [
        "humanoid-schaeffler-erlangen-poc-2025",
        "Bearing rings in clutter"
      ]
    ],
    "refs": [
      {
        "label": "Hexagon · 2026-04-22",
        "url": "https://hexagon.com/about/news-media/press-releases/2026/hexagon-schaeffler-deploy-aeon-humanoids-across-global-factory-network"
      },
      {
        "label": "Hexagon · 2025-06-17",
        "url": "https://hexagon.com/about/news-media/press-releases/2340225/hexagon-launches-aeon-a-humanoid-built-for-industry"
      }
    ]
  },
  "hexagon-aeon-schaeffler-erlangen-gym-2026": {
    "org": "Schaeffler",
    "model": "Hexagon Robotics · AEON",
    "site": "Humanoid Gym, Erlangen, Germany",
    "short": "Learning before deployment",
    "group": "task",
    "finding": "Schaeffler recreates factory situations at a training facility to decide what is ready to test on the floor.",
    "title": "Where does the evidence of learning end?",
    "chart": {
      "type": "flow",
      "caption": "Training sequence at the Humanoid Gym",
      "rows": [
        {
          "ref": 1,
          "value": "Recreate",
          "label": "Bring a task into the gym",
          "detail": "The partners use examples drawn from Schaeffler factories."
        },
        {
          "ref": 2,
          "value": "Imitate",
          "label": "Learn from demonstrations",
          "detail": "AEON uses imitation learning to reproduce the demonstrated actions."
        },
        {
          "ref": 2,
          "value": "Repeat",
          "label": "Validate in the gym",
          "detail": "Teams repeat the task before introducing the capability on the factory floor."
        }
      ]
    },
    "limit": "Rehearsed conditions limit what a successful repetition predicts. The separate multi-machine pilot cannot supply a transfer rate for these skills.",
    "next": "Freeze a skill version and compare first-pass completion on unseen parts in the gym and at the plant, without retraining between tests.",
    "safety": "Keep training privileges separate from live machine commands and review staff consent for demonstrations.",
    "gap": "First-pass results at a new site",
    "measure": {
      "kind": "other"
    },
    "related": [
      [
        "hexagon-aeon-schaeffler-pilot-2025",
        "Machine loading and inspection"
      ],
      [
        "humanoid-schaeffler-erlangen-poc-2025",
        "Bearing rings in clutter"
      ]
    ],
    "refs": [
      {
        "label": "Hexagon Robotics · 2026-08-19",
        "url": "https://robotics.hexagon.com/aeon-trains-at-schaeffler-humanoid-gym/"
      },
      {
        "label": "Hexagon Robotics · 2026-10-15",
        "url": "https://robotics.hexagon.com/schaeffler-humanoid-robotics-at-scale/"
      }
    ]
  },
  "humanoid-schaeffler-erlangen-poc-2025": {
    "org": "Schaeffler",
    "model": "Humanoid · HMND 01 pre-alpha",
    "site": "Erlangen, Germany",
    "short": "Bearing rings in clutter",
    "group": "task",
    "finding": "Both partners report a completed trial with loose metal bearing rings in a near-production setting.",
    "title": "Which step still needs a line test?",
    "chart": {
      "type": "lanes",
      "caption": "From a cluttered bin to the next hardware version",
      "rows": [
        {
          "ref": 1,
          "value": "Bin",
          "label": "Find a ring",
          "detail": "The pre-alpha robot faced loose parts with different positions and orientations."
        },
        {
          "ref": 2,
          "value": "Pick",
          "label": "Extract a metal ring",
          "detail": "Schaeffler confirms completion of the bin-picking proof of concept."
        },
        {
          "ref": 2,
          "value": "Next",
          "label": "Validate Alpha",
          "detail": "The customer describes the Alpha phase as the next step."
        }
      ]
    },
    "limit": "The accounts leave two questions open. Does the success rate fall as the bin empties? Do any picks mark the finished surfaces?",
    "next": "Compare single, undamaged picks per attempt at each fill level with the same mix of rings on both versions.",
    "safety": "Check double picks, dropped rings and the safe procedure for clearing tangled parts.",
    "gap": "Undamaged picks as the bin empties",
    "measure": {
      "kind": "other"
    },
    "related": [
      [
        "hexagon-aeon-schaeffler-pilot-2025",
        "Machine loading and inspection"
      ],
      [
        "hexagon-aeon-schaeffler-erlangen-gym-2026",
        "Learning before deployment"
      ]
    ],
    "refs": [
      {
        "label": "Humanoid · 2025-10-29",
        "url": "https://thehumanoid.ai/humanoid-and-schaeffler-successfully-completed-proof-of-concept-for-bin-picking-with-pre-alpha-robot/"
      },
      {
        "label": "Schaeffler · Bearing ring trial",
        "url": "https://www.linkedin.com/posts/schaeffler_themotiontechnologycompany-humanoidrobots-activity-7389647266472685568-sVde"
      }
    ]
  },
  "neura-tum-robogym-gen4-2026": {
    "org": "Technical University of Munich",
    "model": "NEURA Robotics · 4NE1",
    "site": "TUM RoboGym, Germany",
    "short": "Learning to pack",
    "group": "task",
    "finding": "The university describes learning two linked actions. The supplier also presented a new robot generation.",
    "title": "Can the robot complete an entire box?",
    "chart": {
      "type": "lanes",
      "caption": "Two linked skills and a separate hardware announcement",
      "rows": [
        {
          "ref": 1,
          "value": "Fold",
          "label": "Form the box",
          "detail": "TUM identifies folding the carton as a skill that 4NE1 is learning."
        },
        {
          "ref": 1,
          "value": "Fill",
          "label": "Place parts inside",
          "detail": "The next action depends on the opening and stability of the folded box."
        },
        {
          "ref": 2,
          "value": "Gen 4",
          "label": "Version check",
          "detail": "NEURA reports Gen 4 at the opening. The task description alone does not identify the generation for each training run."
        }
      ]
    },
    "limit": "A training example leaves the rate of complete, undamaged boxes unknown. The opening event cannot supply a production benchmark.",
    "next": "Record robot version, prompts, box geometry, fold errors and correctly packed boxes on unseen carton batches.",
    "safety": "Check pinch points while folding and isolate the training cell before a person clears a jam.",
    "gap": "Complete boxes on unseen batches",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "Technical University of Munich · 2026-10-21",
        "url": "https://www.tum.de/en/news-and-events/all-news/press-releases/details/making-robots-smarter"
      },
      {
        "label": "NEURA Robotics · 2026-10-22",
        "url": "https://neura-robotics.com/tum-robogym-munich-4ne1-gen4-launch/"
      },
      {
        "label": "TUM MIRMI · RoboGym",
        "url": "https://www.mirmi.tum.de/en/mirmi/research/research-centers/robogym/"
      }
    ]
  },
  "hexagon-aeon-volvo-ghent-2026": {
    "org": "Volvo Cars",
    "model": "Hexagon Robotics · AEON",
    "site": "Ghent, Belgium",
    "short": "Placing components",
    "group": "scale",
    "finding": "Volvo’s team is teaching AEON to place components into two fixtures at Ghent.",
    "title": "How far has the factory trial progressed?",
    "chart": {
      "type": "lanes",
      "caption": "Confirmed training and a dated plan",
      "rows": [
        {
          "ref": 1,
          "value": "Nov 2026",
          "label": "Robots at Ghent",
          "detail": "Volvo confirms on-site training and validation."
        },
        {
          "ref": 1,
          "value": "2 fixtures",
          "label": "Initial task",
          "detail": "The team is teaching placement into two holders. This counts fixtures, not completed placements."
        },
        {
          "ref": 2,
          "value": "H1 2027",
          "label": "Planned extension",
          "detail": "Hexagon says more units and a broader factory pilot are planned for the first half of 2027.",
          "variant": "plan"
        }
      ]
    },
    "limit": "Starting on site does not establish dimensional accuracy, fixture-specific cycle times or completion of the planned expansion.",
    "next": "Verify seating against the fixture tolerance and count repeat attempts, damaged parts and accepted placements by fixture and shift.",
    "safety": "Test clearance around both fixtures and require a positive seat check before clamping.",
    "gap": "First-pass fit for each fixture",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "Volvo Cars · 2026-11-26",
        "url": "https://www.volvocars.com/intl/media/press-releases/CC9EB8A9723DD536/"
      },
      {
        "label": "Hexagon Robotics · 2026-11-26",
        "url": "https://robotics.hexagon.com/volvo-cars-aeon-humanoid-robots-for-manufacturing/"
      }
    ]
  },
  "xpeng-iron-auto-guangzhou-2026": {
    "org": "XPENG",
    "model": "XPENG · IRON",
    "site": "Auto Guangzhou, China",
    "short": "Visitor assistance",
    "group": "scale",
    "finding": "XPENG reports eight robots at the show and describes ten days of attendance.",
    "title": "How much visitor service did the robots provide?",
    "chart": {
      "type": "figures",
      "caption": "Event footprint reported by XPENG",
      "rows": [
        {
          "ref": 1,
          "value": "8 robots",
          "label": "Booth appearance",
          "detail": "The Chinese launch account counts IRON units at the stand."
        },
        {
          "ref": 2,
          "value": "3 roles",
          "label": "Visitor-facing work",
          "detail": "Reception, product advice and technology guidance describe three roles. XPENG also reports conference hosting."
        },
        {
          "ref": 3,
          "value": "10 days",
          "label": "Assignment duration",
          "detail": "XPENG’s video description claims full attendance across the event."
        }
      ]
    },
    "limit": "There is no duty roster for each unit. Multiplying eight by ten could overstate exposure. Attendance tells us little about answer quality or remote assistance.",
    "next": "Record staffed and autonomous minutes, questions resolved correctly, escalations and wait times per unit and day.",
    "safety": "Check crowd clearance, recording notices and how staff interrupt inaccurate advice.",
    "gap": "Correct answers per staffed hour",
    "measure": {
      "kind": "other"
    },
    "related": [
      [
        "xpeng-iron-guangzhou-factory",
        "P7+ manufacturing"
      ]
    ],
    "refs": [
      {
        "label": "XPENG China · Auto Guangzhou 2026",
        "url": "https://www.xiaopeng.com/news/company_news/5627.html"
      },
      {
        "label": "XPeng · 2026-11-27",
        "url": "https://www.xpeng.com/pressroom/news/01a22aa946a7a1e838d68a02a211027f"
      },
      {
        "label": "XPeng · 2026-12-09",
        "url": "https://www.youtube.com/watch?v=v4_X_7jFZcY"
      }
    ]
  },
  "asus-gallop-ems-packing-2026": {
    "org": "ASUS",
    "model": "ASUS · Gallop",
    "site": "ASUS group electronics factory",
    "short": "Accessory packing",
    "group": "claim",
    "finding": "ASUS sets a time limit and an accuracy target for packing motherboard accessories. It has yet to publish an achieved rate.",
    "title": "Has Gallop met the packing target?",
    "chart": {
      "type": "threshold",
      "caption": "Target and observed result on the fixed-base station",
      "rows": [
        {
          "ref": 1,
          "value": "15 items",
          "label": "Packing challenge",
          "detail": "The station includes small accessories, many in thin transparent bags."
        },
        {
          "ref": 1,
          "value": "99.5% in 20 s",
          "label": "Target",
          "detail": "ASUS wants the correct set packed within the time budget used for a person.",
          "variant": "target"
        },
        {
          "ref": 1,
          "value": "Undisclosed",
          "label": "Achieved result",
          "detail": "ASUS describes learning and line testing without publishing a measured pass rate.",
          "variant": "gap"
        }
      ]
    },
    "limit": "ASUS is testing two arms on a fixed base in its own factory. The company plans customer pilots for the second half of 2027. A successful grasp alone cannot establish that the entire kit was correct and on time.",
    "next": "Count a pass only when every required item is correct, intact and packed within 20 seconds. Include rework and publish the number of kits tested.",
    "safety": "Check hand clearance at replenishment and prevent a recipe change from silently mixing board variants.",
    "gap": "Complete kits on time",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "ASUS · 2026-11-13",
        "url": "https://press.asus.com/blog/factory-proven-physical-ai-asus-gallop-humanoid-robot"
      },
      {
        "label": "ASUS · 2026-11-16 · Customer pilot plans",
        "url": "https://press.asus.com/blog/asus-co-ceo-cnbc-q3-ai-servers-agentic-ai-gallop-robot/"
      }
    ]
  },
  "agile-audi-ingolstadt-production-lab": {
    "org": "Audi",
    "model": "Agile Robots · mobile dual-arm humanoid",
    "site": "Audi Production Lab, Germany",
    "short": "Sequencing unsorted parts",
    "group": "task",
    "finding": "Audi is testing whether a mobile robot can build an ordered set from unsorted components.",
    "title": "Has the task moved beyond the lab?",
    "chart": {
      "type": "flow",
      "caption": "The route from a container to a sequence",
      "rows": [
        {
          "ref": 1,
          "value": "Container",
          "label": "Locate loose parts",
          "detail": "Agile Robots identifies unstructured bins as a handling challenge."
        },
        {
          "ref": 2,
          "value": "Pick",
          "label": "Select components",
          "detail": "Audi describes mobile dual-arm robots picking parts in its Production Lab."
        },
        {
          "ref": 2,
          "value": "Order",
          "label": "Build the sequence",
          "detail": "Parts have to reach the intended order before transfer to plant logistics."
        }
      ]
    },
    "limit": "Audi confirms the proof of concept. The accounts leave the model, rate of complete sequences and routine plant use open.",
    "next": "Test unseen bin layouts and changed order lists. Count complete sets delivered in order by the deadline, including regrasp time.",
    "safety": "Check route clearance and how a change to the part list is authorised while the robot is moving.",
    "gap": "On-time sequences at the plant",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "Agile Robots · 2026-10-21",
        "url": "https://www.agile-robots.com/en/news/detail/agile-robots-and-audi-to-transform-automotive-logistics/"
      },
      {
        "label": "Audi AG · 2026-10-21",
        "url": "https://www.audi.com/en/media-releases/agile-robots-and-audi-to-transform-automotive-logistics-with-mobile-humanoids-supported-by-dassault-systemes-and-nvidia-18390"
      }
    ]
  },
  "ubtech-walker-s1-audi-faw-changchun-2025": {
    "org": "Audi FAW NEV",
    "model": "UBTECH · Walker S1",
    "site": "Changchun, China",
    "short": "Air-conditioning leak checks",
    "group": "rate",
    "finding": "Audi FAW tested Walker S1 on air conditioning pipes. Its timing covers visual recognition.",
    "title": "How long does a leak check take?",
    "chart": {
      "type": "flow",
      "caption": "What Audi FAW timed during the leak check",
      "rows": [
        {
          "ref": 1,
          "value": "<70 ms",
          "label": "Visual recognition",
          "detail": "Audi FAW reports this time for vision during the pipe and joint inspection."
        },
        {
          "ref": 1,
          "value": "Probe",
          "label": "Position the detector",
          "detail": "A custom wrist attachment connects the robot to a leak detector for pipes and joints."
        },
        {
          "ref": 2,
          "value": "Report",
          "label": "Send the result",
          "detail": "The account describes feedback to the factory system without a complete vehicle inspection time."
        }
      ]
    },
    "limit": "The operator confirms the test. The timing excludes detector dwell and movement between joints. Total station time and the fraction of leaks detected remain open.",
    "next": "Use calibrated leaks and known good joints. Record misses by leak size, false calls and time from vehicle arrival to decision.",
    "safety": "Check detector calibration, exposure controls and who can override a failed inspection.",
    "gap": "Full test time and missed leaks",
    "measure": {
      "kind": "context",
      "exampleRow": 1,
      "scope": "Recognition step only"
    },
    "refs": [
      {
        "label": "Audi FAW NEV · 2025-03-25",
        "url": "https://www.audi-faw-nev.com.cn/zh/Company_information/company_news/2025_03_25.html"
      },
      {
        "label": "Science and Technology Daily · 2025-03-25",
        "url": "https://www.stdaily.com/web/gdxw/2025-03/25/content_314324.html"
      }
    ]
  },
  "humanoid-bosch-buehl-2026": {
    "org": "Bosch",
    "model": "Humanoid · HMND 01 Alpha Wheeled",
    "site": "Bühl, Germany",
    "short": "Mixed box transfers",
    "group": "scale",
    "finding": "Humanoid reports autonomous transfers across five box sizes in a March 2026 factory trial.",
    "title": "What variation did the robot handle?",
    "chart": {
      "type": "flow",
      "caption": "The conveyor-to-trolley test",
      "rows": [
        {
          "ref": 1,
          "value": "Conveyor",
          "label": "Collect boxes",
          "detail": "The robot picked boxes arriving at the logistics station."
        },
        {
          "ref": 1,
          "value": "5 sizes",
          "label": "Adapt the transfer",
          "detail": "The boxes varied in footprint, height and weight. The count describes variety."
        },
        {
          "ref": 1,
          "value": "Trolley",
          "label": "Set down the load",
          "detail": "The reported autonomous step ends with placement on the trolley."
        }
      ]
    },
    "limit": "SWR reported plans to assemble the robots in Bühl from 2027. That is a manufacturing commitment. The unloading trial still lacks a rate by size and a count of damaged boxes.",
    "next": "Randomise the five sizes and report first-pass transfers, drops, damaged packaging and backlog by size and conveyor speed.",
    "safety": "Check safe access for trolley swaps and stop behaviour when a box shifts during lifting.",
    "gap": "Transfer performance by box size",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "Humanoid · 2026-05-21",
        "url": "https://thehumanoid.ai/humanoid-secures-partnership-with-bosch-following-a-successful-poc/"
      },
      {
        "label": "SWR · 2026-08-21",
        "url": "https://www.swr.de/swraktuell/baden-wuerttemberg/bosch-will-in-buehl-humanoide-roboter-bauen-102.html"
      }
    ]
  },
  "ubtech-walker-s1-byd-changsha": {
    "org": "BYD",
    "model": "UBTECH · Walker S1",
    "site": "Changsha, China",
    "short": "Indoor and outdoor logistics",
    "group": "task",
    "finding": "The reported logistics test pairs Walker S1 with a driverless vehicle.",
    "title": "Who completed the delivery?",
    "chart": {
      "type": "lanes",
      "caption": "How two machines shared the work in the supplier’s account",
      "rows": [
        {
          "ref": 1,
          "value": "Handling",
          "label": "Initial training",
          "detail": "October 2024 coverage places Walker S1 in a BYD factory for handling practice."
        },
        {
          "ref": 2,
          "value": "Transfer",
          "label": "Sorting and carrying",
          "detail": "UBTECH described sorting and handling in a trial at the Changsha industrial park."
        },
        {
          "ref": 2,
          "value": "Vehicle",
          "label": "Delivery leg",
          "detail": "The company describes a vehicle working with the humanoid to connect indoor and outdoor transport."
        }
      ]
    },
    "limit": "The supplier describes automation across a combined route. The account gives no per-machine split of distance, time or recoveries.",
    "next": "Time each handoff against the order ID and count deliveries without human assistance across both machines, including missed pickups.",
    "safety": "Verify mutual stop signals, authority to release a load and protection of people crossing the transfer zone.",
    "gap": "End-to-end deliveries without help",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "EyeShenzhen · 2024-10-15",
        "url": "https://www.eyeshenzhen.com/content/2024-10/15/content_31272631.htm"
      },
      {
        "label": "Nanfang Plus · 2024-11-05",
        "url": "https://static.nfnews.com/content/202411/05/c10226336.html"
      }
    ]
  },
  "sanctuary-marks-langley": {
    "org": "Mark’s · Canadian Tire",
    "model": "Sanctuary AI · fifth generation",
    "site": "Langley, British Columbia, Canada",
    "short": "Retail task completions",
    "group": "scale",
    "finding": "The store pilot produced a count of correctly completed tasks across very different kinds of work.",
    "title": "Does 110 tell us how often the robot succeeded?",
    "chart": {
      "type": "figures",
      "caption": "What Sanctuary AI reports for the store test",
      "rows": [
        {
          "ref": 1,
          "value": "1 week",
          "label": "Trial window",
          "detail": "The programme covered the sales floor and back of the store."
        },
        {
          "ref": 1,
          "value": "110",
          "label": "Tasks completed correctly",
          "detail": "Examples include folding, packing and labelling. The total leaves attempts and repetitions by task unspecified."
        },
        {
          "ref": 2,
          "value": "Gen 5",
          "label": "Hardware context",
          "detail": "Sanctuary dates the first commercial use of its fifth generation to early 2023, before Phoenix."
        }
      ]
    },
    "limit": "The count is neither a success percentage nor proof of 110 distinct skills. The breakdown of remote control and autonomous work is missing.",
    "next": "Request consecutive attempts by task, time per correct completion, operator minutes and repeat performance on unfamiliar merchandise.",
    "safety": "Check how staff interrupt a task near shoppers and who may view retail video remotely.",
    "gap": "Attempts and operator time by activity",
    "measure": {
      "kind": "task",
      "exampleRow": 2
    },
    "refs": [
      {
        "label": "Sanctuary AI · 2023-03-07",
        "url": "https://sanctuary.ai/news/sanctuary-ai-deploys-first-humanoid-general-purpose-robot-commercially/"
      },
      {
        "label": "Sanctuary AI · Generation history, 2024",
        "url": "https://sanctuary.ai/news/sanctuary-ai-unveils-the-next-generation-of-ai-robotics/"
      }
    ]
  },
  "agibot-g2-dester-motion1-2026": {
    "org": "deSter",
    "model": "AGIBOT · G2",
    "site": "Fork production line",
    "short": "Start of training",
    "group": "claim",
    "finding": "Motion1 places G2 on a working production line and dates the start of training.",
    "title": "What can we establish about the robot’s job?",
    "chart": {
      "type": "lanes",
      "caption": "Three questions for the same first-hand account",
      "rows": [
        {
          "ref": 1,
          "value": "Site",
          "label": "Production line",
          "detail": "The integrator identifies a deSter line making forks."
        },
        {
          "ref": 1,
          "value": "Training",
          "label": "Stage",
          "detail": "Motion1 reports bringing the robot onto the line to begin teaching it."
        },
        {
          "ref": 1,
          "value": "Open",
          "label": "Assigned action",
          "detail": "The account does not specify which step G2 carried out or how many parts it handled.",
          "variant": "gap"
        }
      ]
    },
    "limit": "The line was operating. That tells us about the environment, while the robot’s production contribution remains unknown.",
    "next": "Identify the input, the exact action and the acceptance check. Request a continuous run with accepted pieces, rejects and operator time.",
    "safety": "Confirm access controls for teaching on a live line and how trial pieces are separated from released product.",
    "gap": "A named action and accepted output",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "Motion1 · 2026-11-30",
        "url": "https://www.linkedin.com/posts/motion-1-robotics_humanoids-robotics-manufacturing-activity-7533069886923685890-FRe6"
      }
    ]
  },
  "humanoid-ford-cologne-2026": {
    "org": "Ford Motor Company",
    "model": "Humanoid · HMND 01 Alpha Wheeled",
    "site": "Cologne Innovation Centre, Germany",
    "short": "Handling rate versus target",
    "group": "rate",
    "finding": "Humanoid reported 83 units per hour against a target of 50. It also reported one hour of uninterrupted operation.",
    "title": "By how much did the reported rate beat the target?",
    "chart": {
      "type": "bars",
      "caption": "Pick-and-place units per hour under trial conditions",
      "rows": [
        {
          "ref": 1,
          "value": "50",
          "label": "Target",
          "detail": "The project’s reference rate for this exercise.",
          "amount": 50,
          "variant": "target"
        },
        {
          "ref": 1,
          "value": "83",
          "label": "Reported result",
          "detail": "That is 33 extra units per hour. Relative to 50, the increase is 66%.",
          "amount": 83
        }
      ]
    },
    "limit": "Humanoid says 60%. Its published counts give (83 − 50) ÷ 50 = 66%. The six weeks quoted by Euronews ran from the first discussion to the on-site demonstration. The reported 97% reliability applies to autonomous pick-and-place under test conditions. Full-shift output remains open.",
    "next": "Obtain the unrounded timing log and repeat the tote run with 8 kg payloads. Track correct transfers per scheduled hour separately from the dual-arm panel task.",
    "safety": "Check load stability during stops and define a separate exclusion zone for sharp-edged panels.",
    "gap": "Repeatable output over full shifts",
    "measure": {
      "kind": "task",
      "exampleRow": 2
    },
    "refs": [
      {
        "label": "Humanoid · 2026-01-20",
        "url": "https://thehumanoid.ai/humanoid-shows-how-robots-will-work-in-tomorrows-factories/"
      },
      {
        "label": "Euronews · 2026-01-20 · Project timeline",
        "url": "https://www.euronews.com/2026/01/20/can-humanoid-ai-robots-really-handle-arduous-factory-work-a-new-ford-factory-trial-exceeds"
      }
    ]
  },
  "apptronik-gxo-lab-2024": {
    "org": "GXO Logistics",
    "model": "Apptronik · Apollo",
    "site": "Laboratory programme",
    "short": "Initial feasibility study",
    "group": "claim",
    "finding": "The original partnership began with laboratory evaluation. It described a path to a distribution centre.",
    "title": "Which milestones were in the 2024 agreement?",
    "chart": {
      "type": "timeline",
      "caption": "Order of phases in the public announcement",
      "rows": [
        {
          "ref": 1,
          "value": "Jun 2024",
          "label": "Agreement",
          "detail": "GXO announced a multi-phase proof of concept with Apptronik."
        },
        {
          "ref": 2,
          "value": "Lab",
          "label": "First evaluation",
          "detail": "The partners placed the initial assessment in a laboratory."
        },
        {
          "ref": 1,
          "value": "Planned",
          "label": "Distribution centre",
          "detail": "A subsequent workplace stage depended on development and validation."
        }
      ]
    },
    "limit": "The 2024 announcement contains no customer-site acceptance result. Later Robot Park work and a US picking pilot are recorded separately.",
    "next": "Request the laboratory exit criteria and a dated record linking a validated software and hardware version to a specific site test.",
    "safety": "Review changes to the safety assessment, remote access and supervisor roles when moving from lab to warehouse.",
    "gap": "When the lab test met its exit criteria",
    "measure": {
      "kind": "other"
    },
    "related": [
      [
        "apptronik-gxo-robot-park",
        "Training coverage"
      ],
      [
        "apptronik-gxo-us-pilot-2026",
        "Small consumer goods"
      ]
    ],
    "refs": [
      {
        "label": "GXO Logistics · 2024-06-20",
        "url": "https://investors.gxo.com/news-releases/news-release-details/gxo-advances-humanoid-strategy-announces-multi-phase-rd/"
      },
      {
        "label": "Apptronik · 2024-06-20",
        "url": "https://apptronik.com/news-collection/gxo-advances-humanoid-strategy-with-apptronik"
      }
    ]
  },
  "apptronik-gxo-us-pilot-2026": {
    "org": "GXO Logistics",
    "model": "Apptronik · Apollo",
    "site": "US pilot",
    "short": "Small consumer goods",
    "group": "task",
    "finding": "GXO reports that Apollo completed a US pilot picking small consumer goods earlier in 2026.",
    "title": "How much of the order did Apollo complete?",
    "chart": {
      "type": "lanes",
      "caption": "Scope of the customer-site statement",
      "rows": [
        {
          "ref": 1,
          "value": "US pilot",
          "label": "Partner account",
          "detail": "GXO describes the earlier pilot in a November 2026 announcement."
        },
        {
          "ref": 2,
          "value": "Picking",
          "label": "Autonomous action",
          "detail": "The partners identify picking small consumer goods as the tested task."
        },
        {
          "ref": 1,
          "value": "Open",
          "label": "Order completion",
          "detail": "The statement supplies no item mix, attempt count or rate of complete orders.",
          "variant": "gap"
        }
      ]
    },
    "limit": "The same announcement mentions over 50 tasks at a training facility. That count cannot be assigned to this customer pilot. The announcements share a source.",
    "next": "Count correct first picks, substitutions, damaged goods, human touches and completed orders per hour on unfamiliar products.",
    "safety": "Check recovery when an item falls or a worker enters the picking area and protect customer order data.",
    "gap": "Correct picks on unfamiliar products",
    "measure": {
      "kind": "other"
    },
    "related": [
      [
        "apptronik-gxo-robot-park",
        "Training coverage"
      ],
      [
        "apptronik-gxo-lab-2024",
        "Initial feasibility study"
      ]
    ],
    "refs": [
      {
        "label": "GXO Logistics · 2026-11-12",
        "url": "https://gxo.com/news_article/gxo-apptronik-expand-humanoid-robotics-partnership/"
      },
      {
        "label": "Apptronik · GXO partnership, 2026",
        "url": "https://apptronik.com/news-collection/gxo-and-apptronik-expand-partnership-to-scale-humanoid-deployment"
      }
    ]
  },
  "leju-kuavo-hengtong": {
    "org": "Jiangsu Hengtong",
    "model": "Leju · Kuavo",
    "site": "China",
    "short": "Factory validation",
    "group": "claim",
    "finding": "Two publications place Kuavo in testing at Hengtong. Neither quantifies manufacturing output.",
    "title": "What does the factory image establish?",
    "chart": {
      "type": "timeline",
      "caption": "Evidence in publication order",
      "rows": [
        {
          "ref": 1,
          "value": "Jul 2024",
          "label": "Validation reported",
          "detail": "CnEVPost relays reports of Kuavo validation at Hengtong and NIO."
        },
        {
          "ref": 2,
          "value": "Jan 2025",
          "label": "Image from Leju",
          "detail": "IT Home reproduces a manufacturer image identifying deployment testing at Hengtong."
        }
      ]
    },
    "limit": "A caption cannot establish a recurring cable-production task, control mode or time spent running between the two reports.",
    "next": "Request the station name, material handled, control mode and a time-stamped series of accepted cycles at Hengtong.",
    "safety": "Check separation from moving equipment and who can approve remote control in the factory.",
    "gap": "A named task and repeated cycles",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "CnEVPost · 2024-07-06",
        "url": "https://cnevpost.com/2024/07/06/nio-validating-humanoid-robot-harmonyos-at-factory/"
      },
      {
        "label": "IT Home · 2025-01-17",
        "url": "https://www.ithome.com/0/825/317.htm"
      }
    ]
  },
  "apptronik-apollo2-mercedes-sindelfingen-2026": {
    "org": "Mercedes-Benz",
    "model": "Apptronik · Apollo 2",
    "site": "Sindelfingen, Germany",
    "short": "Bracket kitting",
    "group": "rate",
    "finding": "Google DeepMind describes Apollo 2 sequencing brackets on a live line. It reports one result across two sites.",
    "title": "What sits behind the 96% figure?",
    "chart": {
      "type": "lanes",
      "caption": "How the kitting system divided the work",
      "rows": [
        {
          "ref": 1,
          "value": "Plan",
          "label": "Track the sequence",
          "detail": "Gemini Robotics ER tracks the order in which the brackets belong."
        },
        {
          "ref": 1,
          "value": "Act",
          "label": "Pick and pack",
          "detail": "Gemini Robotics 2.5 controls hand and arm movements as the system corrects gaps in the sequence."
        },
        {
          "ref": 1,
          "value": "96%",
          "label": "Pilot-level success",
          "detail": "The account covers Sindelfingen and Kecskemét. It gives one success figure for the pilot."
        }
      ]
    },
    "limit": "There is no plant-specific denominator here. Counting the figure again in the earlier Mercedes-Benz programme would duplicate the result.",
    "next": "Separate trials by plant and version. Publish attempts, correct kits before and after recovery, human prompts and delivery deadlines.",
    "safety": "Check who may change a work order, how skipped slots are flagged and when a person can enter the cell.",
    "gap": "Kitting success at Sindelfingen alone",
    "measure": {
      "kind": "context",
      "exampleRow": 3,
      "scope": "Two plants"
    },
    "related": [
      [
        "apptronik-mercedes-berlin-kecskemet",
        "Training versus line tests"
      ]
    ],
    "refs": [
      {
        "label": "Google DeepMind · 2026-11-10",
        "url": "https://deepmind.google/blog/gemini-robotics-2-5-accelerates-real-world-physical-intelligence/"
      }
    ]
  },
  "leju-kuavo-nio-poc": {
    "org": "NIO",
    "model": "Leju · Kuavo",
    "site": "China",
    "short": "Factory proof of concept",
    "group": "claim",
    "finding": "Reports connect Kuavo to NIO testing. The specific station remains unidentified.",
    "title": "Can we assign an inspection task to Kuavo?",
    "chart": {
      "type": "timeline",
      "caption": "Two dated references to this robot",
      "rows": [
        {
          "ref": 1,
          "value": "Jul 2024",
          "label": "Factory validation",
          "detail": "Coverage links HarmonyOS-based Kuavo testing to NIO and Hengtong."
        },
        {
          "ref": 2,
          "value": "Jan 2025",
          "label": "Proof-of-concept image",
          "detail": "Leju’s caption identifies a NIO test. The caption gives no inspected feature or cycle count."
        }
      ]
    },
    "limit": "NIO also tested UBTECH’s Walker S. That robot’s inspection and labelling tasks cannot be transferred to Kuavo on the strength of a shared customer.",
    "next": "Match the Kuavo serial number and software version to a station, recording task, control mode and first-pass results for a complete run.",
    "safety": "Establish which production interfaces the test could access and how trial outputs were isolated from released vehicles.",
    "gap": "A station linked specifically to Kuavo",
    "measure": {
      "kind": "other"
    },
    "related": [
      [
        "ubtech-walker-s-nio-f2",
        "Vehicle quality checks"
      ]
    ],
    "refs": [
      {
        "label": "CnEVPost · 2024-07-06",
        "url": "https://cnevpost.com/2024/07/06/nio-validating-humanoid-robot-harmonyos-at-factory/"
      },
      {
        "label": "IT Home · 2025-01-17",
        "url": "https://www.ithome.com/0/825/317.htm"
      }
    ]
  },
  "ubtech-walker-s-nio-f2": {
    "org": "NIO",
    "model": "UBTECH · Walker S",
    "site": "F2 plant, Hefei, China",
    "short": "Vehicle quality checks",
    "group": "task",
    "finding": "Footage and follow-up reporting identify inspection and badge placement as separate jobs for Walker S.",
    "title": "Which checks and actions did Walker S perform?",
    "chart": {
      "type": "lanes",
      "caption": "Two outputs and the production connection",
      "rows": [
        {
          "ref": 1,
          "value": "Inspect",
          "label": "Locks, belts and lamp covers",
          "detail": "The published footage shows work on door locks, seat belts and headlight covers."
        },
        {
          "ref": 1,
          "value": "Apply",
          "label": "Vehicle emblem",
          "detail": "Affixing a logo produces a physical result that can be checked for position and adhesion."
        },
        {
          "ref": 2,
          "value": "Connect",
          "label": "Use factory tools",
          "detail": "A follow-up account describes integration of the humanoid with NIO’s production tools."
        }
      ]
    },
    "limit": "A quality decision and an applied badge need different measures. Factory-wide automation figures cannot establish Walker S performance.",
    "next": "Blind-test known defects by feature. Separately measure emblem position error, adhesion failures and rework per vehicle.",
    "safety": "Require escalation of uncertain inspection results and verify that an operator can stop the robot near an occupied workstation.",
    "gap": "Defect detection and badge accuracy",
    "measure": {
      "kind": "other"
    },
    "related": [
      [
        "leju-kuavo-nio-poc",
        "Factory proof of concept"
      ]
    ],
    "refs": [
      {
        "label": "CnEVPost · 2024-02-23",
        "url": "https://cnevpost.com/2024/02/23/nio-testing-use-of-humanoid-robots-in-plant/"
      },
      {
        "label": "CnEVPost · 2024-04-07",
        "url": "https://cnevpost.com/2024/04/07/nio-exec-how-factories-use-humanoid-robots/"
      }
    ]
  },
  "kepler-k2-saicgm-shanghai": {
    "org": "SAIC-GM",
    "model": "Kepler · Forerunner K2",
    "site": "Shanghai, China",
    "short": "Factory footage",
    "group": "task",
    "finding": "Kepler’s factory video shows a range of movements. The stated lifting capacity is a different kind of evidence.",
    "title": "How much did K2 actually carry?",
    "chart": {
      "type": "lanes",
      "caption": "Actions shown and a separate specification",
      "rows": [
        {
          "ref": 1,
          "value": "Site test",
          "label": "Factory setting",
          "detail": "Coverage attributes the Shanghai trial to footage released by Kepler."
        },
        {
          "ref": 2,
          "value": "Actions",
          "label": "Boxes and instruments",
          "detail": "Yicai describes box handling, transport and operating instruments in the video."
        },
        {
          "ref": 2,
          "value": "25–30 kg",
          "label": "Two-arm capacity",
          "detail": "The stated capability gives no measured weight for the boxes shown."
        }
      ]
    },
    "limit": "The reports draw on supplier material. They cannot establish that the robot moved its rated load repeatedly or that the customer accepted the output.",
    "next": "Weigh the boxes, record route length and consecutive full cycles, then measure handling errors and instrument errors separately.",
    "safety": "Check load stability at the tested weight and permissions for any instrument that can change the process.",
    "gap": "Weight and throughput in the filmed trial",
    "measure": {
      "kind": "other"
    },
    "refs": [
      {
        "label": "Interesting Engineering · 2025-04-28",
        "url": "https://interestingengineering.com/innovation/china-kepler-humanoid-robot-shanghai-plant"
      },
      {
        "label": "Yicai · 2025-03-15",
        "url": "https://www.yicai.com/news/102511680.html"
      }
    ]
  },
  "xpeng-iron-guangzhou-factory": {
    "org": "XPENG",
    "model": "XPENG · IRON",
    "site": "Guangzhou, China",
    "short": "P7+ manufacturing",
    "group": "claim",
    "finding": "XPENG linked IRON to early work on the P7+ in 2024. The public descriptions stop short of a named operation.",
    "title": "How far can we trace the factory claim?",
    "chart": {
      "type": "lanes",
      "caption": "From a named site to a missing station record",
      "rows": [
        {
          "ref": 1,
          "value": "Nov 2024",
          "label": "Factory announcement",
          "detail": "Launch reporting describes IRON taking on factory roles."
        },
        {
          "ref": 2,
          "value": "P7+",
          "label": "Vehicle programme",
          "detail": "Chinese coverage identifies the Guangzhou plant and partial production roles on this model."
        },
        {
          "ref": 2,
          "value": "Unknown",
          "label": "Specific task",
          "detail": "The account does not identify a workstation, shift volume or accepted part count.",
          "variant": "gap"
        }
      ]
    },
    "limit": "A later assignment at an auto show establishes a different use. It cannot fill the gaps in the factory record or establish continuous work since 2024.",
    "next": "Request an operation code, date, robot revision, number of attempts and accepted assemblies on that P7+ station.",
    "safety": "Verify the limits of production access and who approves rework before a vehicle moves on.",
    "gap": "Which production step IRON completed",
    "measure": {
      "kind": "other"
    },
    "related": [
      [
        "xpeng-iron-auto-guangzhou-2026",
        "Visitor assistance"
      ]
    ],
    "refs": [
      {
        "label": "Interesting Engineering · 2024-11",
        "url": "https://interestingengineering.com/innovation/china-xpeng-iron-humanoid-robot"
      },
      {
        "label": "Zhidx via Sina · 2024-11-06",
        "url": "https://portal.sina.com.hk/news-china/sina/2024/11/06/1033130/%E5%B0%8F%E9%B5%ACai%E6%A9%9F%E5%99%A8%E4%BA%BA%E4%BE%86%E4%BA%86%EF%BC%81%E8%BA%AB%E9%AB%981%E7%B1%B38%EF%BC%8C%E7%94%A8%E4%B8%8A%E5%A4%A7%E6%A8%A1%E5%9E%8B%EF%BC%8C%E5%B7%B2%E9%80%B2%E5%BB%A0/"
      }
    ]
  }
};
