import {Canvas,useFrame,useThree, type ThreeEvent} from "@react-three/fiber";
import {OrbitControls,RoundedBox} from "@react-three/drei";
import {useEffect,useMemo,useRef,useState, type MutableRefObject} from "react";
import * as THREE from "three";
import gsap from "gsap";
import Fallback from "./FallbackScene";
import type {Lab, Method, NodeInfo, ScoreRun, Telemetry} from "./contracts";
import {METHOD_COLORS,fmt} from "./metrics";
export type SceneMode="topology"|"stack"|"ribbon";
export interface SceneProps {lab:Lab;run:ScoreRun;telemetry:Telemetry;method:Method;frame:number;threshold:number;selected:string;setSelected:(s:string)=>void;setThreshold:(v:number)=>void;mode:SceneMode;lite:boolean;playing:boolean;cameraProgress:MutableRefObject<number>;reset:number}
const healthy="#ACDED0", alert="#EA9A4C";
const V=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
function nodePosition(n:NodeInfo){return V((n.tier-2)*3.0,0,n.lane*1.55)}
const scoreAt=(run:ScoreRun,s:string,m:Method,i:number)=>run.services.find(x=>x.id===s)?.methods[m].scores[i]??null;
/** Canvas-backed sprite labels, no DOM portal lifecycle and explicit GPU disposal. */
function Label({text,sub,color="#d8ebe6",position,width=2.0,selected=false,onClick}:{text:string;sub?:string;color?:string;position:[number,number,number];width?:number;selected?:boolean;onClick?:()=>void}){
 const texture=useMemo(()=>{
  const c=document.createElement("canvas");c.width=384;c.height=sub?100:70;
  const ctx=c.getContext("2d")!;ctx.clearRect(0,0,c.width,c.height);
  ctx.fillStyle=selected?"#244842":"#0a1518e8";ctx.strokeStyle=selected?"#ACDED0":"#53757a";ctx.lineWidth=2;
  ctx.beginPath();ctx.roundRect(3,3,c.width-6,c.height-6,10);ctx.fill();ctx.stroke();
  ctx.font="600 32px ui-monospace, monospace";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#e3efeb";ctx.fillText(text,c.width/2,sub?32:35,c.width-16);
  if(sub){ctx.font="26px ui-monospace, monospace";ctx.fillStyle=color;ctx.fillText(sub,c.width/2,71,c.width-16)}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
 },[text,sub,color,selected]);
 useEffect(()=>()=>texture.dispose(),[texture]);
 return <sprite position={position} scale={[width,width*(sub?100:70)/384,1]} renderOrder={10} onClick={onClick?(e)=>{e.stopPropagation();onClick()}:undefined}><spriteMaterial map={texture} transparent depthTest={false} depthWrite={false} toneMapped={false}/></sprite>
}
function Fresnel({color}:{color:string}){
 const uniforms=useMemo(()=>({uColor:{value:new THREE.Color(color)}}),[color]);
 return <mesh scale={[1.03,1.03,1.03]}><boxGeometry args={[1.55,.52,1.05]}/><shaderMaterial transparent depthWrite={false} side={THREE.FrontSide} blending={THREE.AdditiveBlending} uniforms={uniforms}
 vertexShader={'varying vec3 vN; varying vec3 vV; void main(){vec4 p=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal);vV=normalize(-p.xyz);gl_Position=projectionMatrix*p;}'}
 fragmentShader={'uniform vec3 uColor;varying vec3 vN;varying vec3 vV;void main(){float f=pow(1.0-abs(dot(normalize(vN),normalize(vV))),2.6);gl_FragColor=vec4(uColor,f*.32);}'} /></mesh>;
}
function Pod({n,p}:{n:NodeInfo;p:SceneProps}){
 const group=useRef<THREE.Group>(null), hovered=useRef(false);
 const {invalidate}=useThree();
 const v=scoreAt(p.run,n.id,p.method,p.frame);
 const color=v===null?"#526976":v>p.threshold?alert:healthy;
 const selected=p.selected===n.id;
 useEffect(()=>()=>{document.body.style.cursor=""},[]);
 useFrame((_,dt)=>{if(!group.current)return;const target=hovered.current||selected?.21:0;group.current.position.y=THREE.MathUtils.damp(group.current.position.y,target,12,dt);group.current.rotation.z=THREE.MathUtils.damp(group.current.rotation.z,hovered.current?.04:0,12,dt);if(Math.abs(group.current.position.y-target)>.005)invalidate();});
 const pos=nodePosition(n);
 const click=(e:ThreeEvent<MouseEvent>)=>{e.stopPropagation();p.setSelected(n.id);};
 return <group position={pos.toArray()}><group ref={group} onClick={click} onPointerOver={e=>{e.stopPropagation();hovered.current=true;document.body.style.cursor="pointer";invalidate();}} onPointerOut={()=>{hovered.current=false;document.body.style.cursor="";invalidate();}}>
   <RoundedBox args={[1.62,.55,1.05]} radius={.14} smoothness={3} castShadow><meshPhysicalMaterial color="#173e40" metalness={.62} roughness={.24} transparent opacity={.92} clearcoat={.8} emissive={color} emissiveIntensity={selected?.30:.10}/></RoundedBox>
   <RoundedBox args={[1.42,.08,.84]} radius={.08} smoothness={2} position={[0,.31,0]}><meshStandardMaterial color="#294a4c" metalness={.65} roughness={.34}/></RoundedBox>
   <mesh position={[-.49,.37,-.25]}><boxGeometry args={[.42,.022,.075]}/><meshBasicMaterial color={color}/></mesh>
   <mesh position={[.55,.37,-.25]}><sphereGeometry args={[.045,10,8]}/><meshBasicMaterial color={color}/></mesh>
   {!p.lite&&<Fresnel color={color}/>}
   <mesh position={[0,-.31,0]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[.89,.94,44]}/><meshBasicMaterial color={color} transparent opacity={selected?.75:.18} side={THREE.DoubleSide}/></mesh>
   <Label text={n.id} sub={v===null?"NO SAMPLE":fmt(v,3)+"×"} color={color} position={[0,.77,.16]} selected={selected}/>
 </group></group>;
}
function Conduits({p}:{p:SceneProps}){
 const nodes=new Map(p.lab.topology.nodes.map(n=>[n.id,n]));
 const curves=useMemo(()=>p.lab.topology.edges.flatMap(e=>{
  const a=nodes.get(e.source),b=nodes.get(e.target);
  if(!a||!b)return [];
  const av=nodePosition(a),bv=nodePosition(b);av.y=-.32;bv.y=-.32;
  return [{source:e.source,target:e.target,curve:new THREE.CubicBezierCurve3(av,V(av.x+.7,-.60,av.z),V(bv.x-.7,-.60,bv.z),bv)}];
 }),[p.lab.topology]);
 const packet=useRef<THREE.InstancedMesh>(null);const dummy=useMemo(()=>new THREE.Object3D(),[]);
 const rates=useMemo(()=>Object.fromEntries(p.telemetry.series.filter(s=>s.metric==="request_rate").map(s=>[s.service,s.values[p.frame]??0])),[p.telemetry,p.frame]);
 useFrame(({clock})=>{if(!packet.current)return;const time=clock.elapsedTime;let i=0;for(const item of curves){const rate=rates[item.source]??0;for(let q=0;q<3;q++){const t=(q/3+(p.playing?time*(.08+Math.min(rate,120)/1800):p.frame*.023))%1;dummy.position.copy(item.curve.getPoint(t));dummy.scale.setScalar(rate>0?.8:0.25);dummy.updateMatrix();packet.current.setMatrixAt(i++,dummy.matrix);}}packet.current.instanceMatrix.needsUpdate=true;});
 return <>{curves.map((c,i)=><mesh key={i}><tubeGeometry args={[c.curve,20,.026,5,false]}/><meshBasicMaterial color={scoreAt(p.run,c.source,p.method,p.frame)!==null&&scoreAt(p.run,c.source,p.method,p.frame)!>p.threshold?alert:"#5899a2"} transparent opacity={.48}/></mesh>)}
 {!p.lite&&<instancedMesh ref={packet} args={[undefined,undefined,curves.length*3]}><sphereGeometry args={[.064,8,6]}/><meshBasicMaterial color="#C4F8E8"/></instancedMesh>}</>;
}
function TopologyScene({p}:{p:SceneProps}){
 return <group><Conduits p={p}/>{p.lab.topology.nodes.map(n=><Pod key={n.id} n={n} p={p}/>)}<gridHelper args={[20,30,"#2f5257","#1a2c30"]} position={[0,-.72,0]}/></group>;
}
function StackScene(){
 return <group>{["Detector arena","Python + DuckDB","OTel collector + Prometheus","Local OpenTelemetry Demo"].map((name,i)=><group key={name} position={[0,2-i*1.3,0]}><RoundedBox args={[7,.3,4.3]} radius={.19}><meshPhysicalMaterial color={i===0?"#204f45":"#153035"} metalness={.4} roughness={.25} transparent opacity={.85} emissive="#8cd4ca" emissiveIntensity={.045}/></RoundedBox><Label text={name} position={[0,.65,0]} width={4.6}/></group>)}</group>;
}
function Ribbon({p,dragging}:{p:SceneProps;dragging:MutableRefObject<boolean>}){
 const height=3.8, xlen=11, lanes=p.run.services.length;
 const drag=useRef<{y:number;start:number}|null>(null);
 const segments=useMemo(()=>p.run.services.map((s,j)=>{
  const pos:number[]=[];const scores=s.methods[p.method].scores;for(let i=1;i<scores.length;i++){
    if(scores[i-1]===null||scores[i]===null)continue;
    const x=(k:number)=>k/(scores.length-1)*xlen-xlen/2;
    pos.push(x(i-1),Math.min(4,scores[i-1]!)*height/4,j*.56-(lanes-1)*.28,x(i),Math.min(4,scores[i]!)*height/4,j*.56-(lanes-1)*.28);
  }
  return {id:s.id,pos:new Float32Array(pos)};
 }),[p.run,p.method,lanes]);
 const planeY=p.threshold*height/4;
 function down(e:ThreeEvent<PointerEvent>){e.stopPropagation();drag.current={y:e.nativeEvent.clientY,start:p.threshold};dragging.current=true;(e.target as unknown as {setPointerCapture:(id:number)=>void}).setPointerCapture(e.pointerId);}
 function move(e:ThreeEvent<PointerEvent>){if(!drag.current)return;e.stopPropagation();p.setThreshold(Math.round(Math.max(.2,Math.min(3,drag.current.start+(drag.current.y-e.nativeEvent.clientY)*.012))*100)/100);}
 function up(e:ThreeEvent<PointerEvent>){if(!drag.current)return;drag.current=null;dragging.current=false;(e.target as unknown as {releasePointerCapture:(id:number)=>void}).releasePointerCapture(e.pointerId);}
 return <group position={[0,-1,0]}>
  <gridHelper args={[14,28,"#477379","#253e43"]}/>
  {segments.map(s=><lineSegments key={s.id}><bufferGeometry><bufferAttribute attach="attributes-position" args={[s.pos,3]}/></bufferGeometry><lineBasicMaterial color={s.id===p.selected?METHOD_COLORS[p.method]:"#527780"} transparent opacity={s.id===p.selected?1:.34}/></lineSegments>)}
  {p.run.services.map((s,i)=><Label key={s.id} text={s.id} position={[-6.1,.16,i*.56-(lanes-1)*.28]} width={1.55} onClick={()=>p.setSelected(s.id)}/>)}
  <group position={[0,planeY,0]} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
   <mesh rotation={[-Math.PI/2,0,0]}><planeGeometry args={[xlen+1.1,lanes*.56+.6]}/><meshBasicMaterial color="#EA9A4C" transparent opacity={.10} side={THREE.DoubleSide} depthWrite={false}/></mesh>
   <RoundedBox args={[1.2,.22,.65]} radius={.1} position={[5.75,0,lanes*.28+.2]}><meshStandardMaterial color="#EE9C53" emissive="#EA9A4C" emissiveIntensity={.5}/></RoundedBox>
   <Label text={"DRAG · "+p.threshold.toFixed(2)+"×"} position={[5.8,.3,lanes*.28+.2]} width={2.2} color="#EA9A4C"/>
  </group>
  <mesh position={[p.frame/(p.run.timestamps.length-1)*xlen-xlen/2,1.65,0]} rotation={[0,Math.PI/2,0]}><planeGeometry args={[lanes*.56,3.3]}/><meshBasicMaterial color="#B0D1E0" transparent opacity={.08} side={THREE.DoubleSide} depthWrite={false}/></mesh>
  <Label text="TIME → · SCORE CLIPPED 4×" position={[0,-.2,lanes*.28+.7]} width={5.2}/>
 </group>;
}
function CameraRig({p}:{p:SceneProps}){
 const {camera,invalidate,size}=useThree();const controls=useRef<React.ComponentRef<typeof OrbitControls>>(null);const dragging=useRef(false);
 const target=useRef(V(13,10,14));
 useEffect(()=>{target.current=p.mode==="stack"?V(5,6,10):p.mode==="ribbon"?V(3,11,13):V(1,13,12);
 const cam=camera as THREE.OrthographicCamera;
 cam.zoom=Math.min(size.width/(p.mode==="stack"?10:14.5),size.height/(p.mode==="stack"?8.5:p.mode==="ribbon"?10.8:10.2));cam.updateProjectionMatrix();controls.current?.target.set(0,0,0);
 if(p.lite||matchMedia("(prefers-reduced-motion: reduce)").matches){camera.position.copy(target.current);controls.current?.update();invalidate();return;}
 const tween=gsap.to(camera.position,{x:target.current.x,y:target.current.y,z:target.current.z,duration:.65,ease:"power2.inOut",onUpdate:()=>{controls.current?.update();invalidate();}});
 return()=>{tween.kill()};
 },[p.mode,p.reset,p.lite,camera,invalidate,size.width,size.height]);
 useFrame(()=>{if(controls.current)controls.current.enabled=!dragging.current;});
 return <><ambientLight intensity={1.1}/><directionalLight position={[5,9,6]} color="#d2f8f1" intensity={3}/><pointLight position={[-7,5,-3]} color="#4e8fce" intensity={45}/><pointLight position={[4,3,5]} color="#EA9A4C" intensity={24}/>
 <OrbitControls ref={controls} enableDamping minZoom={15} maxZoom={110} maxPolarAngle={Math.PI*.48}/>{p.mode==="topology"?<TopologyScene p={p}/>:p.mode==="stack"?<StackScene/>:<Ribbon p={p} dragging={dragging}/>}</>;
}
function available(){return typeof WebGL2RenderingContext!=="undefined"}
export default function Scene(p:SceneProps){
 const [webgl,setWebgl]=useState(available);const visible=useRef<HTMLDivElement>(null);const [onScreen,setOnScreen]=useState(true);
 useEffect(()=>{if(!visible.current)return;const obs=new IntersectionObserver(e=>setOnScreen(e[0].isIntersecting));obs.observe(visible.current);return()=>obs.disconnect()},[]);
 return <div ref={visible} className="scene-wrap">{(!webgl||p.lite)?<Fallback p={p}/>:<Canvas orthographic dpr={p.lite?1:[1,1.65]} gl={{antialias:!p.lite,powerPreference:"high-performance",alpha:true}} camera={{position:[1,13,12],zoom:45,near:.1,far:100}} frameloop={p.playing&&onScreen&&!p.lite?"always":"demand"} onCreated={({gl})=>{gl.domElement.addEventListener("webglcontextlost",e=>{e.preventDefault();setWebgl(false)},{once:true})}}><CameraRig p={p}/></Canvas>}</div>;
}
