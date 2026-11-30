const engines = [
  {
    title: "MuJoCo", mode: "Live in browser",
    summary: "Google DeepMind's physics engine for articulated motion, contacts and robot learning.",
    details: "The engine advances rigid-body dynamics and resolves contacts and constraints. Models use MJCF. The browser lab compiles the engine to single-threaded WebAssembly. Native MuJoCo, MJX and MuJoCo Warp are separate execution paths.",
    links: [["Run the friction lab", "#experiment"], ["Engine documentation", "https://mujoco.readthedocs.io/en/4.0.1/overview.html"]],
  },
  {
    title: "Newton", mode: "Verified CPU recording",
    summary: "A Warp-based physics engine with interchangeable solvers, maintained by NVIDIA, Google DeepMind and Disney Research.",
    details: "The CPU experiment uses XPBD to resolve contact constraints during a drop and slide. The recording identifies the actual engine version and execution device. Newton also supports acceleration on compatible NVIDIA GPUs. Solver and platform options depend on the release.",
    links: [["See the drop-and-slide run", "#newton"], ["Newton documentation", "https://newton-physics.github.io/newton/stable/guide/overview.html"]],
  },
  {
    title: "Isaac Sim", mode: "Native GPU · licence for public streaming",
    summary: "NVIDIA's simulation platform for robot testing, synthetic data generation and integration with robot software.",
    details: "Isaac Sim combines USD scenes, physics, sensors and rendering. Isaac Lab builds learning workflows around simulation. A live browser session streams a native process over WebRTC. Public third-party streaming requires checking the NVIDIA AI Enterprise entitlement.",
    links: [["Isaac Sim documentation", "https://docs.isaacsim.omniverse.nvidia.com/"], ["NVIDIA licensing FAQ", "https://docs.isaacsim.omniverse.nvidia.com/6.2.0/common/license-faq.html"]],
  },
  {
    title: "Genesis World", mode: "Verified CPU recording",
    summary: "A robotics simulation platform that provides scene, physics and rendering tools through a Python API.",
    details: "Build a scene, add rigid or deformable entities, configure solvers and drive the simulation from Python. The platform exposes CPU and GPU settings. This is the simulation project, distinct from the Genesis AI company listing.",
    links: [["Inspect recorded contact", "./native/?engine=genesis"], ["Genesis World documentation", "https://genesis-world.readthedocs.io/"]],
  },
  {
    title: "Gazebo Harmonic", mode: "Verified DART recording",
    summary: "Open Robotics' simulation stack for controllers, robot sensors and system integration.",
    details: "SDF describes the world, models, systems and sensors. Gazebo can run physics headlessly. A browser can display a running scene through Gazebo's WebSocket bridge. ROS 2 integrations cover common robot workflows.",
    links: [["Inspect recorded contact", "./native/?engine=gazebo"], ["Gazebo Harmonic documentation", "https://gazebosim.org/docs/harmonic/"], ["Web visualisation", "https://gazebosim.org/docs/harmonic/web_visualization/"]],
  },
  {
    title: "UAIbot", mode: "Browser kinematics",
    summary: "Robot modelling and kinematic examples for inspecting the relationship between joint angles and end-effector pose.",
    details: "UAIbot can animate articulated models in the browser. The experiment should be interpreted as joint-space and task-space kinematics, with reachability and target error. Contact dynamics require a different setup.",
    links: [["Run the kinematics lab", "./uaibot/"], ["UAIbot project", "https://uaibot.github.io/"]],
  },
  {
    title: "BamBot", mode: "Upstream browser simulator",
    summary: "Browser-based simulation for low-cost arms and Unitree robots.",
    details: "BamBot's environment runs MuJoCo-powered simulations in the browser. Its presets and control tools vary by robot. Use the upstream application to try the published models.",
    links: [["Open BamBot", "https://bambot.org/"]],
  },
  {
    title: "Lucky Engine", mode: "Desktop application",
    summary: "A visual application for building and running robot scenes with MuJoCo physics.",
    details: "The editor and its robot simulation tools are packaged as a desktop application. Deployment or redistribution needs to follow the provider's terms and the licence of each asset.",
    links: [["Lucky Robots downloads", "https://luckyrobots.com/download"]],
  },
  {
    title: "ABB RobotStudio", mode: "Vendor application",
    summary: "Offline programming and simulation of ABB industrial robots and workcells.",
    details: "RobotStudio models layouts, robot paths and cycle execution. Its virtual controller is suited to checking ABB programs. Public cloud or embedded access depends on the vendor offering and terms.",
    links: [["ABB RobotStudio", "https://www.abb.com/global/en/areas/robotics/products/software/robotstudio-suite"]],
  },
  {
    title: "MATLAB Simulink", mode: "Licensed desktop or online account",
    summary: "Block-diagram modelling of dynamic systems, control and robotic workflows.",
    details: "Simulink integrates block models over time. Simscape Multibody and Robotics System Toolbox add different capabilities and are separately scoped. Public access to a model depends on its licence and products used.",
    links: [["Simulink documentation", "https://www.mathworks.com/help/simulink/"], ["Simscape Multibody", "https://www.mathworks.com/products/simscape-multibody.html"]],
  },
  {
    title: "Robotic World Model", mode: "Research simulation · task-specific",
    summary: "A learned simulator from ETH Zurich's Robotic Systems Lab for policy optimisation.",
    details: "The learned dynamics are scoped to the data and task in the paper. Running the authors' model requires a compatible checkpoint, data rights and a reproduction of the documented environment.",
    links: [["Authors’ code and experiments", "https://github.com/leggedrobotics/robotic_world_model"]],
  },
  {
    title: "Reachy 2 digital twin", mode: "Robot-specific environment",
    summary: "A robot-specific environment for developing with Pollen Robotics' Reachy 2.",
    details: "The upstream Docker image packages Reachy 2 software for development without a physical robot. The Unity visualisation and the stand-alone core have distinct functions. Verify the scope of the environment before drawing conclusions about physical fidelity.",
    links: [["Reachy 2 documentation", "https://docs.pollen-robotics.com/"], ["Pollen Robotics images", "https://hub.docker.com/u/pollenrobotics"]],
  },
];

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function populateLibrary(grid) {
  for (const { title, mode, summary, details, links } of engines) {
    const card = element("article", "", "engine");
    const disclosure = document.createElement("details");
    disclosure.append(element("summary", "How it runs"), element("p", details));
    const sources = element("p", "", "sources");
    for (const [label, url] of links) {
      const anchor = element("a", label);
      anchor.href = url;
      sources.append(anchor);
    }
    card.append(element("p", mode, "mode"), element("h3", title), element("p", summary), disclosure, sources);
    grid.append(card);
  }
}
