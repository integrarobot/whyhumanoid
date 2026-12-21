// Editorial review of named public sources. Catalogue scope is checked separately.
export const reviewed = '2026-12-21';
export const studies = {
  "unitree-novares-sesena-poc-2026": {
    "org": "Novares",
    "model": "G1-D",
    "task": "Packing parts",
    "tag": "Parts packed",
    "question": "How often did a part reach the bin?",
    "lead": "At the end of the belt, the G1-D had time to retry some missed grasps. Bleu Robotics counted 207 successful grasps in 213 attempts in 65 minutes. Of the 207 parts presented, 206 reached the bin. Box transport was a separate task.",
    "steps": [
      [
        "Input",
        "Four parts per mould cycle"
      ],
      [
        "Robot",
        "Locate, grasp and retry"
      ],
      [
        "Output",
        "Count parts in the bin"
      ]
    ],
    "limit": "The first run stopped at 100 °C in a shoulder joint. Settings, training examples and posture changed. Pooling the five runs would hide those differences.",
    "next": "How many good parts reach the right bin per scheduled hour, across shifts and mould changes?",
    "safety": "Check thermal stops, restart authority and intervention time. Internal motor temperature cannot establish safe contact.",
    "refs": [
      {
        "label": "Bleu Robotics · five runs",
        "url": "https://bleu-robotics.com/blog/novares-packing-1-hour-trial"
      },
      {
        "label": "Novares · plant statement",
        "url": "https://www.novaresteam.com/poc-conducted-at-novares-sesena-plant-delivers-first-results/"
      }
    ],
    "kind": "trials"
  },
  "unitree-g1-idlogistics-griesheim-2026": {
    "org": "ID Logistics",
    "model": "G1 EDU6 · IDA",
    "task": "Warehouse sorting",
    "tag": "Test site",
    "question": "Could IDA sort a full inbound shift?",
    "lead": "ID Logistics trained IDA in Griesheim to distinguish cartons from flexible mailers and place them in shipping boxes using tactile hands. A matching robot trained separately at Terra Robotics.",
    "steps": [
      [
        "Griesheim",
        "IDA at ID Logistics"
      ],
      [
        "Training",
        "Carton or mailer?"
      ],
      [
        "Next test",
        "Live order stream"
      ]
    ],
    "limit": "The partners still had to select the task and robot for their live pilot. The announced four to five candidate scenarios are options under consideration.",
    "next": "For each package type, how many items reach the right box undamaged per paid hour, including resets?",
    "safety": "Ask how operators clear jams, stop motion and authorise a restart.",
    "refs": [
      {
        "label": "ID Logistics · pp. 1–2",
        "url": "https://www.id-logistics.com/media/2026/11/PR-ID-Logistics-Humanoid-Robots-Germany.pdf"
      },
      {
        "label": "LOGISTIK HEUTE",
        "url": "https://logistik-heute.de/news/kontraktlogistik-id-logistics-germany-testet-humanoiden-roboter-ida-273187.html"
      }
    ],
    "kind": "pair"
  },
  "unitree-g1-terra-loehne-2026": {
    "org": "Terra Robotics",
    "model": "G1 EDU6 · Heinz",
    "task": "Parallel training",
    "tag": "Transfer test",
    "question": "What transferred from Heinz to IDA?",
    "lead": "Terra Robotics trained Heinz in Löhne while the ID Logistics team programmed IDA in Griesheim. Both learned the same sorting task. Their teams could compare methods using matching hardware.",
    "steps": [
      [
        "Löhne",
        "Heinz at Terra Robotics"
      ],
      [
        "Training",
        "Carton or mailer?"
      ],
      [
        "Next test",
        "Transfer without retraining"
      ]
    ],
    "limit": "The joint release describes two sites and a shared method. It gives no cross-site test of one trained policy or throughput benchmark.",
    "next": "Can the same software version handle an unseen parcel mix at both sites, with the same acceptance rules?",
    "safety": "Record software changes, transfer approvals and recovery steps separately for each site.",
    "refs": [
      {
        "label": "ID Logistics · pp. 1–2",
        "url": "https://www.id-logistics.com/media/2026/11/PR-ID-Logistics-Humanoid-Robots-Germany.pdf"
      }
    ],
    "kind": "pair"
  },
  "unitree-g1-ncstate-howl": {
    "org": "NC State AIR Lab",
    "model": "G1 · Howl",
    "task": "Floor eggs",
    "tag": "Workload range",
    "question": "How much of the flock’s output needs collecting?",
    "lead": "NC State estimates the fraction of eggs laid outside the nest in some cage-free settings. This range describes the farm workload. Researchers are training Howl to locate and handle eggs.",
    "steps": [
      [
        "Find",
        "Detect an egg on the floor"
      ],
      [
        "Handle",
        "Control grip pressure"
      ],
      [
        "Check",
        "Confirm an intact egg"
      ]
    ],
    "limit": "The university describes a research goal. Later coverage describes training with virtual reality. Neither establishes how many floor eggs Howl can recover intact during a shift.",
    "next": "Out of all accessible floor eggs, how many reach the basket intact without a person stepping in?",
    "safety": "Track contact with birds, broken shells, cleaning time and human entries into the work area.",
    "refs": [
      {
        "label": "NC State · From Code to Coop",
        "url": "https://magazine.cals.ncsu.edu/code-to-coop/"
      },
      {
        "label": "Kyunghyang Shinmun · November update",
        "url": "https://www.khan.co.kr/en/article/202611220911007"
      }
    ],
    "kind": "range"
  },
  "unitree-h2-baweitong-substation": {
    "org": "Bawei Tong",
    "model": "H2",
    "task": "Substation work",
    "tag": "Reported workflow",
    "question": "Who checks that the operation was correct?",
    "lead": "Guangming describes a Bawei Tong platform that interprets work orders, navigates a substation, performs a task and checks the result. The report attributes the workflow to an H2 with uRobot OS.",
    "steps": [
      [
        "Work order",
        "Interpret the request"
      ],
      [
        "Field action",
        "Locate and operate equipment"
      ],
      [
        "Verification",
        "Check and log the result"
      ]
    ],
    "limit": "The account describes a continuous sequence. The public source gives no operator-signed log of completed jobs, exceptions or exposure hours.",
    "next": "Across eligible work orders, how often did an independent check agree with the robot’s reported result?",
    "safety": "Request the site’s safety assessment, access controls, approval logs and records of safe stops. The account describes a trial.",
    "refs": [
      {
        "label": "Guangming Online · field report",
        "url": "https://tech.gmw.cn/2026-09/16/content_39003907.htm"
      }
    ],
    "kind": "process"
  },
  "unitree-x1-own-factory-2026": {
    "org": "Unitree Robotics",
    "model": "G1 · in-house",
    "task": "Motor assembly",
    "tag": "Factory trial",
    "question": "Did the assembled motor pass inspection?",
    "lead": "Unitree reports a pilot of UnifoLM-X1-0 in its own factory. The filing describes assembly of joint motors. The G1 identification comes from coverage of the demonstration. The filing passage does not identify a robot version.",
    "steps": [
      [
        "Setting",
        "Manufacturer’s own line"
      ],
      [
        "Task",
        "Assemble a joint motor"
      ],
      [
        "Evidence gap",
        "Independent quality check"
      ]
    ],
    "limit": "An internal pilot can reveal integration problems. Its results cannot be transferred to a customer line without evidence on tooling, part tolerances and quality control.",
    "next": "How many motors passed end-of-line inspection on the first attempt, and how much rework was needed?",
    "safety": "Check fixture isolation, operator access during resets and policy version control.",
    "refs": [
      {
        "label": "Unitree · PDF p. 110",
        "url": "https://static.cninfo.com.cn/finalpage/2026-07-31/1225449783.PDF"
      },
      {
        "label": "Humanoids Daily · demonstration",
        "url": "https://www.humanoidsdaily.com/news/unitree-deploys-g1-humanoids-to-manufacture-robot-parts"
      }
    ],
    "kind": "process"
  },
  "cgworks-nutrimotion-upa-araguari-2026": {
    "org": "AHBB · Araguari",
    "model": "G1 · NutriMotion",
    "task": "Meal transport",
    "tag": "Test boundaries",
    "question": "Where did the meal delivery test end?",
    "lead": "AHBB identifies meal transport as the initial NutriMotion test at the Araguari urgent care unit. Local reporting shows a robot carrying trays in corridors and interacting with people. The facility’s notice does not specify the hardware version.",
    "steps": [
      [
        "Reported",
        "Tray transport"
      ],
      [
        "Observed on video",
        "Movement in the corridor"
      ],
      [
        "Unmeasured",
        "Correct delivery and handover"
      ]
    ],
    "limit": "The municipality described a test. Medication delivery was discussed as a possible use. The report does not establish a clinical service or a purchase.",
    "next": "How many assigned trays reach the right destination on time without a spill or staff intervention?",
    "safety": "Ask how staff can stop the robot, how tray hygiene is checked and what happens to camera data around patients.",
    "refs": [
      {
        "label": "AHBB · NutriMotion",
        "url": "https://pt.linkedin.com/posts/ahbb_inova%C3%A7%C3%A3o-e-tecnologia-na-sa%C3%BAde-p%C3%BAblica-activity-7536052917036998656-9eEN"
      },
      {
        "label": "g1 Triângulo Mineiro",
        "url": "https://g1.globo.com/mg/triangulo-mineiro/noticia/2026/12/13/video-robo-treinado-com-ia-entrega-alimentos-e-acena-para-pacientes-em-hospital-de-mg.ghtml"
      }
    ],
    "kind": "process"
  },
  "series-uri-harvard-campaign": {
    "org": "Series",
    "model": "G1 · Uri",
    "task": "Campus campaign",
    "tag": "Audience reach",
    "question": "Did the audience engage with the robot?",
    "lead": "Series described Uri at Harvard Square and at a football game. The company reported one million views on social media in 24 hours. That figure describes campaign reach.",
    "steps": [
      [
        "Event",
        "Public appearances"
      ],
      [
        "Media",
        "Views reported by Series"
      ],
      [
        "Outcome gap",
        "Verified conversions"
      ]
    ],
    "limit": "A view need not represent a unique person or a completed interaction. Series ran the campaign. The location does not establish a deployment by the university.",
    "next": "How many people completed an interaction, and how many later signed up compared with a similar event without the robot?",
    "safety": "Review crowd separation, operator oversight and consent for recording people in public.",
    "refs": [
      {
        "label": "Series · company release",
        "url": "https://www.globenewswire.com/news-release/2025/10/02/3160422/0/en/Viral-college-startup-Series-appoints-humanoid-robot-CMO-as-it-takes-over-Harvard-campus.html"
      }
    ],
    "kind": "reach"
  }
};
