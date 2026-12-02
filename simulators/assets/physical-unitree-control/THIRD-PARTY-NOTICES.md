# Experimental task controller sources

Updated: 2026-12-02.

The neural weights are converted from the following pinned research policies. Their original licences and notices are retained in this directory. The authored task references and controller adaptations do not imply endorsement or measured hardware performance.

- NVIDIA Agile H2: [original model and revision](https://huggingface.co/nvidia/agile_wbc_unitree_h2/tree/222da1dfecdb708fb77a64096451ce162feec2da), NVIDIA Open Model License. See `NVIDIA-LICENSE` and `NVIDIA-NOTICE`. This policy is transferred to the source H2 and Luna descriptions; neither transfer is a manufacturer task certification.
- Unitree H1-2: [official RL Gym revision](https://github.com/unitreerobotics/unitree_rl_gym/tree/276801e46c5d433564f24658bac64f254b7d2d4b), `deploy/pre_train/h1_2/motion.pt`, BSD-3-Clause. See `UNITREE-RL-LICENSE`. The walking policy controls twelve leg joints; the experiment retains the full dexterous-hand robot source.
- SpacemiT R1: [component revision](https://github.com/spacemit-robotics/humanoid_unitree_r1/tree/4c03fd3f8588699ca065aa0ae9f640667b190ec4) and its [published policy archive](https://archive.spacemit.com/spacemit-ai/model_zoo/rl/humanoid_unitree_r1/motion/policy.onnx). The component describes bundled policy resources under Apache-2.0 and publishes this exact download. See `SPACEMIT-LICENSE`, `SPACEMIT-NOTICE` and `SPACEMIT-README.md`. No separate policy licence or restriction was found; this basis is also recorded in the descriptor. The network is transferred to the complete R1 source and, with explicit coordinate retargeting, Elf2.

Physical robot packages retain their own licences beside their original descriptions in `../physical-models/`. A policy licence does not replace a robot model licence. The JSON descriptors record original revisions and tensor integrity hashes. Each experiment reports the executing engine and its measured outcome.

The ideal grasp models do not simulate finger closure. These source-model experiments do not establish controller robustness under other conditions or fidelity to a real robot.
