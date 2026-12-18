# Recorded grip data and actuator previews

The Rapier trial is the source. Save the two complete JSON exports in order (Firm grip, Slippery) as an array in grips.json. The settings are 0.5 kg, 10 N per jaw, 0 mm offset and friction 0.65 or 0.08. Each trial covers three seconds at 240 Hz. Both readers use every eighth frame, including both endpoints. Each therefore has 91 samples per trial. These records are fixed examples. No visitor experiments are uploaded.

## Rerun

Use Python with rerun-sdk 0.47.0. Copy tools/simulators/record-grips.py into the same temporary folder as grips.json, create rr-lab and run the script there. The SDK generates a fresh recording ID. The two cubes are translated horizontally for simultaneous inspection. Positions and sizes use metres and the scalar series show lift in millimetres. Copy grips.rrd into simulators/assets/rerun. The on-demand viewer uses the MIT option of @rerun-io/web-viewer 0.47.0, with analytics and update checks off. The local loader reads the gzip-compressed upstream binary, also accepting HTTP decompression. No change to the physics or the WebAssembly binary.

## LeRobot

In a temporary subdirectory beside grips.json, run tools/simulators/write-grips.mjs (copy it into that subdirectory first) with hyparquet-writer 0.18.10. Copy the generated datasets directory under simulators/assets/lerobot. The two v2.1-style episode files are an inspection sample, with scalar columns for the commanded rise in mm, cube displacement in mm and measured pad loads in N. The lift command is reconstructed from the control schedule in simulators/assets/rapier/physics.js. This sample has no images, policy or training statistics. The browser reads the two local files using Hugging Face's JavaScript reader, with the dataset endpoint set to the current asset directory. Bundle it with esbuild 0.28.2 using the dependency versions and integrity records in the adjacent JSON file.

```sh
esbuild @huggingface/lerobot --bundle --format=esm --platform=browser --outfile=reader.js --minify
```

## Verification

Run the simulator library, ecosystem and editorial tests and use node tools/verify-rerun.mjs with CHROMIUM_EXECUTABLE_PATH set. Repeat against the public site using --base https://whyhumanoid.com. The preview on the Modelica and Julia pages uses the closed form of the first-order force equation. The checks cover its controls and both generated source files. The compilers and solvers run separately.
