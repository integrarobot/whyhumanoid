export function bulletGeometryDescriptor(item,{id,name,meshData}={}) {
  const g=item.geometry,rgba=item.material?.rgba??item.rgba??[.68,.7,.73,1];
  const base={id,name:name??item.name??`geometry-${id}`,type:g.type,rgba,hidden:Boolean(item.hidden),sourceGeomId:item.sourceGeomId??null};
  if(g.type==='box')return {...base,size:g.size.map((v)=>v/2)};
  if(g.type==='sphere')return {...base,size:[g.radius,0,0]};
  if(g.type==='cylinder'||g.type==='capsule')return {...base,size:[g.radius,g.length/2,0]};
  if(g.type==='mesh'){
    const data=g.vertices?g:meshData?.get?.(g.asset??g.filename)??meshData?.[g.asset??g.filename];
    if(!data?.vertices||!data?.faces)return null;
    const scale=g.scale??[1,1,1],vertices=Array.from(data.vertices,(v,i)=>v*scale[i%3]);
    return {...base,size:[1,1,1],vertices,faces:Array.from(data.faces)};
  }
  throw new Error(`Unsupported visual geometry ${g.type}`);
}
