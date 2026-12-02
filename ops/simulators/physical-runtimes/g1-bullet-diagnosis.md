# G1 Bullet controller correction study

Updated: 2026-12-02. Work in progress on `codex/simulators-task-controllers-2026-12-02`; experiments below do not change production by themselves.

## Observed causes

The source MJCF adds 0.01 kg m² scalar armature at each actuated joint. The maximal-coordinate Ammo conversion does not reproduce that joint-space inertia. With source PD gains evaluated explicitly every 1 ms, small wrist/ankle inertias produce alternating velocities before significant non-floor contacts: a wrist changes from -3.6 to +6.8 to -21.6 to +53.3 rad/s in the first four milliseconds. Actuator torques remain clipped to source bounds; clipping alone does not make an explicit derivative feedback integration stable.

An isolated 50 ms experiment, holding policy, gains, material coefficients and initial state fixed, measured peak joint speed 175.008 rad/s at 1 ms versus 25.136 rad/s at 0.2 ms. The latter is not a hardware speed specification; it demonstrates that the original failure includes integration instability.

The exact source initial state also places four foot contact points 2.4–2.7 mm below the floor. MuJoCo's soft contact initially reports about 4–5 N at each. Bullet's hard penetration correction can inject a large initial velocity. The native `splitImpulse` option, with its penetration threshold set to zero, separates position-error correction from physical kinetic impulse. No external robot pose correction is added by JavaScript.

The original adapter used the same body friction coefficient sqrt(0.6) everywhere, so Bullet's product rule yielded 0.6 for robot–floor and robot–object interactions. The source robot material is 1.0, while floor/object are 0.6 and MuJoCo uses the larger coefficient. Robot coefficient 1/sqrt(0.6), floor/object sqrt(0.6), matches robot–floor=1.0, robot–object=1.0 and floor–object=0.6. Robot–robot mixing then differs (1.667); this remains an explicit solver/material approximation.

Initial perception was checked separately: out of 3,072 pixels, only two differed by more than 1 cm between the source MuJoCo image and native Bullet hull rays. Mean absolute normalized difference was 2.7e-5, maximum 0.01382; the first CNN action differed by at most 0.000356. This does not establish depth parity throughout a rollout, but it does not support blaming the initial collapse on an arbitrary image substitution.

## Verified transport candidate

`g1-bullet-transport-candidate.json` records a fresh six-second run with 0.2 ms integration, native split impulse, matched robot contact friction, unchanged source motor gains and unchanged source walking policy. The object travelled 1.893 m; its final tilt was about 9.4 degrees, the pelvis stayed at 0.786 m and no fall was detected. Maximum connector force was 10.63 N, below its 80 N release limit. Four independent wheel hinges and equal/opposite forces at the real palm/handle points remain active. A fresh repetition with the final code is required before promotion.

## Pickup controller experiment

Simply reducing the integration step can enable an actual bilateral lift, but source carry/place phases can still lose balance or drop the object after pickup. Experiments preserve source masses, inertias, collision geometry and motor effort limits. No root forces, kinematic robot bodies or body-pose writes are allowed.

The adapted task controller has three explicit mechanisms:

1. The source pickup CNN drives bounded joint PD torques from fresh robot state and current Bullet ray depth.
2. An ideal compliant palm grip may latch only after both native hand–object contact manifolds are present within 1 mm and at least one carries a positive native impulse. A 400 N/m, 12 Ns/m spring joins the actual contact points. It applies equal/opposite forces and corresponding moments, is capped at the selected grip force, and releases permanently on overload. This is a declared rigid-hand approximation, not simulated fingers.
3. After the free object rises more than 0.35 m, a candidate switches to the source walking policy with zero velocity command for balance. Arm targets are held through bounded PD torques; joint angles and the free root are still integrated by Bullet. The validation target is at least 9.9 s of fresh dynamics, no fall, final object lift over 0.3 m and at least two seconds in the hold phase. A lifted frame followed by a fall is not accepted as task success.

Current pickup candidates and their counterexamples remain under evaluation. Changing a solver setting, gain, grip rule or controller phase requires a fresh run and matching source hashes. A heavy/weak-grip case must also demonstrate a physically meaningful failure or overload response.

## Articulated dynamics audit, 2026-12-02

An independent reconstruction from the source COM tensors, joint axes and Jacobians matched the analytical mass matrix to 1.42e-14. The original 120-iteration maximal-coordinate sequential solver nevertheless returned a waist-yaw response roughly eleven times the correct free-flight acceleration and even wrong signs in some cross-couplings. At 1,000 iterations the response approached the analytical result. The conversion of tensors/axes was not the cause of that isolated error.

A temporary float64 Ammo build with the native Dantzig MLCP solver reproduced the complete free-flight inverse-inertia column to approximately 1e-10. Two historical implementation issues in Ammo's bundled Bullet MLCP were backported from current Bullet: use the declared global CFM rather than fixed constants; preserve references to solver rows and apply only the impulse delta, so solved contact impulses reach the manifold and warm starting does not count them twice. These are experimental build patches, not an assertion that the source policy now completes the tasks.

A separate Featherstone ABA experiment includes the source scalar armature in the articulated denominator, D = Sᵀ I_A S + a. Native acceleration deltas used by contact impulses reuse that same denominator. `verify-bullet-articulated-inertia.mjs` verifies four 1 Nm response columns and four native point-impulse responses against the source analytical M⁻¹ and M⁻¹Jᵀ; all eight pass at absolute joint-response error below 1e-6. A nonzero-velocity Coriolis comparison also matched to 1.4e-11 rad/s² in a separate diagnostic.

The 2013 Featherstone implementation included in the old Ammo source required additional corrections: initialize velocities before use, consume external joint/point forces before clearing them, update articulated-inertia caches before building contact rows, use unilateral joint-limit impulses (0..max rather than -max..max), and return native solved normal impulses to contact manifolds. These corrections preserve dynamics and expose actual contact forces; none writes a simulated body pose during integration. However, complete pickup and transport runs still failed. This preliminary implementation is not promoted, and the next experiment builds the current Bullet articulated implementation rather than accumulating unvalidated patches on the old prototype.

Disabling positional ERP removes the initial 2–3 mm penetration kick but does not by itself establish task success. The initial geometric overlap, contact impulse response, joint limits, friction mixing and finite-step integration must all remain disclosed in any promoted build. No experiment that lifts a box and subsequently falls is accepted as pickup success.
