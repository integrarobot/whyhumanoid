const get = id => document.getElementById(id);
const modelica = location.pathname.includes('/openmodelica/');
const filename = modelica ? 'GripResponse.mo' : 'grip-response.jl';
const controls = ['force', 'tau', 'delay'].map(get);
const code = get('response-code');
function update() {
  const [target, tauMs, delayMs] = controls.map(input => input.valueAsNumber);
  const tau = (tauMs / 1000).toFixed(3);
  const end = (delayMs / 1000).toFixed(3);
  const fraction = -Math.expm1(-delayMs / tauMs);
  controls.forEach((input,i) => {
    get(input.id + '-value').textContent = input.value + (i ? ' ms' : ' N');
  });
  get('response-meter').value = fraction;
  get('response-result').textContent = 'After ' + delayMs + ' ms the pad reaches ' +
    (target * fraction).toFixed(3) + ' N (' + (100 * fraction).toFixed(2) + '% of target).';
  code.textContent = modelica ? `model GripResponse
  parameter Real target(unit="N") = ${target}.0;
  parameter Real tau(unit="s") = ${tau};
  Real force(unit="N", start=0, fixed=true);
equation
  tau * der(force) = target - force;
  annotation(experiment(StartTime=0, StopTime=${end}, Tolerance=1e-8));
end GripResponse;
` : `using DifferentialEquations
target = ${target}.0  # N
tau = ${tau}     # seconds
t_end = ${end}   # seconds
rate(force, p, t) = (p.target - force) / p.tau
problem = ODEProblem(rate, 0.0, (0.0, t_end), (; target, tau))
solution = solve(problem, Tsit5(); reltol=1e-8, abstol=1e-10)
println(solution.u[end], " N")
`;
}
for (const input of controls) input.oninput = update;
get('response-save').textContent = 'Download ' + filename;
get('response-save').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([code.textContent],{type:'text/plain'}));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
get('response-reset').onclick = () => {
  for (const input of controls) input.value = input.defaultValue;
  update();
};
update();
get('response-lab').hidden = false;
