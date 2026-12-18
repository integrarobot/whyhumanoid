import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {workbenchProfiles,workbenchLabPages} from '../simulators/assets/simulator-workbench-profiles.js';
import {createStepRunner} from '../simulators/assets/simulator-step-runner.js';
import {simulatorLanding,simulatorLabPage,simulatorsAtlas} from './simulators-view.mjs';
const ui=readFileSync(new URL('../simulators/assets/simulator-workbench.js',import.meta.url),'utf8').replace(/^import[^;]+;/,`const profiles=${JSON.stringify(workbenchProfiles)};`).replace('export function enhanceSimulatorWorkbenches','function enhanceSimulatorWorkbenches');

test('all owned laboratories retain their real parameter controls in the shared shell',()=>{
  assert.equal(new Set(workbenchProfiles.map(p=>p.id)).size,workbenchProfiles.length);
  assert.equal(workbenchProfiles.length,18);
  for(const id of ['g1','asimov','skills','physical','guided','bambot','reachy','uaibot','native','forecast','calvin','ramp','newton','palletizing','manipulation'])assert.ok(workbenchProfiles.some(p=>p.id===id),`adapter ${id} is preserved`);
  for(const name of ['landing',...workbenchLabPages]){
    const html=name==='landing'?simulatorLanding(simulatorsAtlas()):simulatorLabPage(name).body;
    const {window:w}=new JSDOM(html,{url:'https://whyhumanoid.com/simulators/',runScripts:'outside-only'});
    try {
    w.IntersectionObserver=class{observe(){}disconnect(){}};
    const original=[...w.document.querySelectorAll('input,select')].filter(n=>workbenchProfiles.some(p=>n.closest(p.root)));
    const roots=workbenchProfiles.flatMap(p=>[...w.document.querySelectorAll(p.root)]);
    if(name!=='landing')assert.equal(roots.length,1,`${name}: register an adapter for every dedicated lab`);
    w.eval(ui);
    assert.equal(w.document.querySelectorAll('[data-sim-workbench]').length,roots.length,name);
    for(const input of original){if(input.dataset.swbSource)continue;assert.ok(input.isConnected,`${name}: detached ${input.outerHTML}`);assert.ok(input.closest('.swb-panel,.swb-transport,.swb-view'),`${name}: hidden parameter ${input.outerHTML}`);assert.equal(input.closest('.swb-legacy'),null);}
    for(const root of roots){const shell=root.querySelector('[data-sim-workbench]');for(const action of ['play','step','reset','export','3d','side','top','fit','fullscreen'])assert.ok(shell.querySelector(`[data-swb-action="${action}"]`),`${name}: ${action}`);assert.ok(shell.querySelector('select[aria-label="Playback speed"]'));assert.equal(shell.querySelectorAll('[role=tab][aria-selected=true]').length,1);const allTabs=[...shell.querySelectorAll('[role=tab]')];for(let i=0;i<allTabs.length;i++){allTabs[i].dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));assert.equal(w.document.activeElement,allTabs[(i+1)%allTabs.length],`${name}: keyboard traverses every tab`);}const tab=shell.querySelectorAll('[role=tab]')[1];if(tab){tab.click();assert.equal(tab.getAttribute('aria-selected'),'true');assert.equal(w.document.getElementById(tab.getAttribute('aria-controls')).hidden,false);}}
    assert.equal(w.document.querySelector('iframe'),null,name);
    }finally{w.close();}
  }
});

test('shared transport forwards real actions and does not change model parameters',()=>{
 const {window:w}=new JSDOM(simulatorLabPage('bambot').body,{url:'https://whyhumanoid.com/simulators/',runScripts:'outside-only'});
 try {
 w.IntersectionObserver=class{observe(){}};
 const source=w.document.getElementById('run');source.disabled=false;
 let runs=0;source.addEventListener('click',()=>runs++);
 w.eval(ui);
 const shell=w.document.querySelector('[data-sim-workbench]');shell.querySelector('[data-swb-action=play]').click();assert.equal(runs,1);assert.equal(w.document.getElementById('speed').value,'100');
 const buttons=shell.querySelectorAll('[role=tab]');buttons[0].dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));assert.equal(w.document.activeElement,buttons[1]);
 }finally{w.close();}
});

test('wall-clock playback rates keep one callback per fixed engine step, clamp duration and pause',()=>{
 const oldRAF=globalThis.requestAnimationFrame,oldCancel=globalThis.cancelAnimationFrame;
 const queue=new Map();let next=0,steps=0,resets=0;
 globalThis.requestAnimationFrame=fn=>{queue.set(++next,fn);return next;};globalThis.cancelAnimationFrame=id=>queue.delete(id);
 const frame=t=>{const callbacks=[...queue.values()];queue.clear();callbacks.forEach(fn=>fn(t));};
 try{
 const runner=createStepRunner({count:100,batch:4,advance:()=>steps++,present(){},initialise:()=>resets++});
 runner.reset();runner.step();assert.equal(steps,1);assert.equal(runner.running,false);
 runner.play();frame(100);frame(100+1000/60);assert.equal(steps,5);runner.pause();frame(200);assert.equal(steps,5);
 runner.setSpeed(2);runner.play();frame(300);frame(300+1000/60);assert.equal(steps,13);runner.pause();
 runner.reset();assert.equal(resets,2);assert.equal(runner.completed,0);
 for(let i=0;i<101;i++)runner.step();assert.equal(runner.completed,1);assert.equal(resets,3);
 }finally{globalThis.requestAnimationFrame=oldRAF;globalThis.cancelAnimationFrame=oldCancel;}
});
