// Input: the two JSON exports from Firm grip and Slippery in the Rapier lab.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {parquetWriteBuffer} from 'hyparquet-writer';
const root = 'datasets/whyhumanoid/grips/resolve/main/';
const trials = JSON.parse(readFileSync('../grips.json'));
const tasks=['Lift the cube by 180 mm'];
mkdirSync(root+'meta',{recursive:true});
mkdirSync(root+'data/chunk-000',{recursive:true});
const save=(path,obj)=>writeFileSync(root+'meta/'+path,Array.isArray(obj)?obj.map(x=>JSON.stringify(x)+'\n').join(''):JSON.stringify(obj,null,2)+'\n');
const features = {};
for (const [i,trial] of trials.entries()) {
  const frames=trial.frames.filter((_,k)=>k%8===0);
  if(frames.length!==91||trial.params.force!==10||trial.params.offset!==0) throw Error('Expected standard trials');
  const signal=(name,read,type='FLOAT')=>{
    features[name]={dtype:type==='FLOAT'?'float32':'int64',shape:[1],names:null};
    return {name,data:frames.map(read),type};
  };
  const columns=[
    signal('observation.state',f=>f.lift),
    signal('observation.left_n',f=>f.contacts[0]),
    signal('observation.right_n',f=>f.contacts[1]),
    signal('action',f=>{const u=Math.min(1,Math.max(0,(f.t-1)/1.3));return 180*u*u*(3-2*u)}),
    signal('timestamp',f=>f.t),
    signal('index',(_,k)=>BigInt(91*i+k),'INT64'),
    signal('frame_index',(_,k)=>BigInt(k),'INT64'),
    signal('task_index',()=>0n,'INT64'),
    signal('episode_index',()=>BigInt(i),'INT64')
  ];
  writeFileSync(root+'data/chunk-000/episode_00000'+i+'.parquet',new Uint8Array(parquetWriteBuffer({columnData:columns})));
}
save('episodes.jsonl',trials.map((_,episode_index)=>({episode_index,tasks,length:91})));
save('tasks.jsonl',[{task_index:0,task:tasks[0]}]);
save('info.json',{codebase_version:'v2.1',robot_type:'rapier_parallel_gripper',total_episodes:2,total_frames:182,total_tasks:1,total_videos:0,total_chunks:1,chunks_size:1000,fps:30,splits:{train:'0:2'},data_path:'data/chunk-{episode_chunk:03d}/episode_{episode_index:06d}.parquet',features});
