# Can the Unitree G1 be programmed?

[Canonical page](<https://whyhumanoid.com/answers/can-the-unitree-g1-be-programmed/>) · Answer snapshot `answers-ec92ca22d109` · Editorial review 2026-12-07 by Claude

Secondary development (programming with the Unitree SDK) is supported on the G1 EDU configuration, as the catalogue records it from the maker’s page; the catalogue also records that the base G1 does not support secondary development. Which configuration a listing sells matters: of 85 reviewed store and quote routes for the Unitree G1, 54 name an EDU configuration, 6 name the base, and 19 do not say which. 3 reviewed software profiles document work with the G1 at their own scope; none of them grants a licence or SDK rights for a particular unit. Confirm the configuration, SDK rights and support with the seller before buying.

## What the catalogue record documents

- The catalogue records the Unitree SDK with secondary development for the EDU configuration. (Software: “Unitree SDK (EDU, secondary development)”)
- The catalogue records that the base G1 does not support secondary development. (Buyer checks: “Base G1 does not support secondary development”)
- Manipulation and autonomy depend on what the EDU buyer develops; they are not a delivered capability. (Autonomy / supervision: “manipulation and autonomy depend on user development (EDU)”)
- The EDU price was not published on the manufacturer page read for the catalogue. (Price / availability: “G1 EDU: contact sales”)
- Application variants are outside the reviewed base and EDU record. (Model checked: “G1-A / G1-D / G1+ / G1-Comp / G1-Boxing are separate application variants not covered here”)

Separate catalogue records with a similar name, not covered: [G1 by Galbot](<https://whyhumanoid.com/humanoids/galbot-g1-35/>); [G1 by Agibot](<https://whyhumanoid.com/humanoids/agibot-g1-147/>); [G1+ by Unitree](<https://whyhumanoid.com/humanoids/unitree-g1-252/>).

## Attributed values

- payload test conditions: G1 maximum arm load approximately 2 kg; G1 EDU approximately 3 kg (G1 base; G1 EDU kept separate; Maximum arm load varies with arm extension; not a sustained bilateral or nominal-duty rating.; source <https://www.unitree.com/g1/>, checked 2026-11-27)
- runtime unclassified claim hours: 2 (G1 base; G1 EDU kept separate; Approximate OEM battery life; G1 base; task and load not disclosed.; source <https://www.unitree.com/g1/>, checked 2026-11-27)

## Configurations named by reviewed routes

- Base or Basic named by the listing: 6
- EDU configuration named by the listing: 54
- Application variant (Comp or Boxing) named by the listing: 4
- Other named configuration; base or EDU not stated: 3
- Configuration not identified as base or EDU by the listing: 16
- Accessory for the G1, not a robot: 2

## Software that documents work with the G1

- [LeRobot](<https://whyhumanoid.com/software/lerobot/>), Unitree G1 (29 DoF): documented-hardware-and-simulation-integration. Official guide documents real-robot connections and MuJoCo simulation for the 29-DoF embodiment.
- [LeRobot](<https://whyhumanoid.com/software/lerobot/>), Unitree G1 (23 DoF): documented-hardware-integration-with-feature-limits. Joint configuration is supported; native MuJoCo simulation and SONIC whole-body control are not supported in the reviewed guide.
- [NVIDIA Isaac GR00T N1.7](<https://whyhumanoid.com/software/groot/>), Unitree G1: documented-embodiment-and-provider-demo. REAL\_G1 is listed as a pretrained embodiment tag; the README shows real G1 evaluation/demonstrations. This review did not reproduce them.
- [ProtoMotions 3](<https://whyhumanoid.com/software/protomotions/>), Unitree G1: simulation-assets-and-provider-hardware-demo. G1 configurations and checkpoints are supplied; Metatron is shown on real G1. Transfer evidence is checkpoint-specific.

## How this answer is derived

- Robot: Humanoids catalogue record 138 (G1 by Unitree). Separate catalogue records with a similar name are not included: G1 by Galbot, G1 by Agibot, G1+ by Unitree.
- Configurations: every reviewed commercial link for record 138 (85), classified by the configuration its listing name states: EDU named, Base or Basic named, application variant, another named configuration, not identified, or an accessory. A listing that does not name the configuration is never assumed to be EDU.
- Software: reviewed Software profiles whose robot relations name the Unitree G1, with the relationship and evidence they record. A repository, model checkpoint or simulation asset documents that work exists; it does not establish a licence, SDK rights or an operating capability for a purchased unit.

## Dates

- Humanoids catalogue: 2026-12-11 (catalogue export (snapshot) date)
- Robot commercial links: 2026-12-03 (snapshot export date)
- Integrators: 2026-12-11 (snapshot date)
- Software profiles: 2026-12-11 (snapshot export date)
- Attribute verification ledger: 2026-11-27 (ledger as-of date)
- Answer text: 2026-12-07 (editorial review by Claude)

Records are claims as their sources state them, not facts verified by Why Humanoid?. The canonical URL loads the current page, not an archived copy. [All answers](<https://whyhumanoid.com/answers/>)
