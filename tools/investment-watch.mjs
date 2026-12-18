const leads = [
  [
    "THNQ",
    "AI fund",
    "How much weight remains in robotics after separating broad AI exposure? Compare holdings on the same date.",
    "https://www.roboglobaletfs.com/thnq?hsLang=en"
  ],
  [
    "Amazon",
    "Fleet operations",
    "Does coordinating a larger fleet reduce cost per order after support costs?",
    "https://www.aboutamazon.com/news/operations/amazon-million-robots-ai-foundation-model?trk=article-ssr-frontend-pulse_publishing-image-block"
  ],
  [
    "Meta",
    "Tactile research",
    "Who earns manufacturing or licensing income from the DIGIT design?",
    "https://ai.meta.com/research/publications/digit-a-novel-design-for-a-low-cost-compact-high-resolution-tactile-sensor-with-application-to-in-hand-manipulation/"
  ],
  [
    "Orbbec",
    "Depth sensing",
    "Which camera designs have moved from architecture discussions to volume shipments?",
    "https://www.orbbec.com/blog/3d-vision-humanoid-robots-architecture-guide/"
  ],
  [
    "CATL",
    "Batteries and factory use",
    "Can battery sales to third parties be separated from trials in its own factories?",
    "https://www.catl.com/en/news/6881.html"
  ],
  [
    "SKF",
    "Bearings",
    "Which thin-section bearings have qualified for a production joint?",
    "https://www.skf.com/in/products/thin-section-bearings/industry-pages/solutions-for-robotics-industry"
  ],
  [
    "Timken",
    "Industrial motion",
    "Is a robotics design win material relative to the rest of the business?",
    "https://www.timken.com/markets/automation-robotics-industrial-solutions/"
  ],
  [
    "NSK",
    "Bearings",
    "What portion of precision bearing demand is attributable to humanoid joints?",
    "https://www.nsk.com/content/dam/nsk/common/company/investors/library/pdf/nsk_report/NSK2025_web_en_A3.pdf#page=13"
  ],
  [
    "Luxshare Precision",
    "Factory automation",
    "Is there evidence of robot assembly for customers beyond internal automation?",
    "https://www.luxshare-ict.com/Public/Uploads/uploadfile/files/20231019/lixunjingmi2020nianniandubaogaoyingwenban.PDF#page=22"
  ],
  [
    "Vishay Precision Group",
    "Measurement",
    "Do filings identify any robot customer or force sensor volumes?",
    "https://ir.vpgsensors.com/financials/quarterly-results/"
  ],
  [
    "Micron",
    "Memory",
    "How much memory does a deployed robot require compared with its training infrastructure?",
    "https://www.micron.com/about/micron-glossary/humanoids"
  ],
  [
    "TSMC",
    "Chip fabrication",
    "Can robotics wafer demand be isolated from wider AI orders?",
    "https://www.tsmc.com/english/intelligence-revolution-leadership-silicon"
  ],
  [
    "AeroVironment",
    "Ground systems",
    "Which capabilities transfer from unmanned ground systems to manipulation?",
    "https://www.avinc.com/domains/land/"
  ],
  [
    "JL Mag",
    "Motor magnets",
    "Has rotor development turned into repeat production orders?",
    "https://ir.jlmag.com.cn/upload/2026-09/178934855042193400.pdf#page=19"
  ],
  [
    "Minth Group",
    "Contract manufacturing",
    "Who owns the design and how many machines have customers accepted?",
    "https://www.minthgroup.com/ENG/contents/113/1287.html"
  ],
  [
    "Shanghai Beite",
    "Precision parts",
    "Do filings separate prototype screws from recurring deliveries?",
    "https://static.cninfo.com.cn/finalpage/2026-04-23/1225144315.PDF#page=5"
  ],
  [
    "Hanwei Electronics",
    "Sensors",
    "Which tactile products have customer qualification and published volumes?",
    "https://hwsensor.com/about/"
  ],
  [
    "Suzhou Inovance Automotive",
    "Automotive drives",
    "Which contracts belong to this subsidiary rather than its parent?",
    "https://en.inovance-automotive.com/company_profile"
  ],
  [
    "Zhejiang XCC Group",
    "Bearings · secondary lead",
    "Can an issuer filing confirm the reported robot parts activity?",
    "https://www.anchorterminal.com/robots/parts/xcc/"
  ],
  [
    "Shutterstock",
    "Data licensing",
    "Do licences include robot training rights and suitable action labels?",
    "https://www.shutterstock.com/ko/press/Shutterstock-Builds-on-Leadership-i4BBd"
  ],
  [
    "GoPro",
    "Wearable cameras",
    "Check the corporate transaction status first. Who can authorise footage reuse?",
    "https://investor.gopro.com/press-releases/press-release-details/2026/GOPRO-ENTERS-INTO-DEFINITIVE-AGREEMENT-TO-MERGE-WITH-STARMAN-OPTICAL-INC-/default.aspx"
  ],
  [
    "Axon Enterprise",
    "Drone operations",
    "Do customer permissions allow any secondary use of footage?",
    "https://www.axon.com/newsroom/press-releases/axon-air-drone-as-first-responder-programs-cutting-response-times"
  ],
  [
    "Snap",
    "Wearable computing",
    "Can first-person recordings be paired with actions under explicit consent?",
    "https://investor.snap.com/news/news-details/2026/SPECS-AR-Glasses-Begin-Shipping-A-New-Kind-of-Computing-Has-Arrived/default.aspx"
  ],
  [
    "SharkNinja",
    "Household robots",
    "Is household mapping useful for manipulation beyond navigation?",
    "https://www.sharkninja.com/vacuums-air-care/vacuum-cleaners/robot-vacuums/robot-vacuums"
  ]
];
export function candidates(){
 return ['Robotics and industrial research','Data rights and adjacent markets','AI fund'].map((title,i)=>{
 const group=[leads.slice(1,19),leads.slice(19),leads.slice(0,1)][i];
 return `<details><summary>${title} (${group.length})</summary><div class="ig-grid">${group.map(([name,topic,q,url])=>`<p><a href="${url}" rel="noreferrer">${name} ↗</a> · ${topic}<br>${q}</p>`).join('')}</div></details>`;
 }).join('');
}
