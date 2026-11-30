let loading;

export function loadEngine() {
  loading ??= import("./vendor/mujoco/mujoco.js")
    .then(({ default: createMujoco }) => createMujoco())
    .catch((error) => {
      loading = undefined;
      throw error;
    });
  return loading;
}
