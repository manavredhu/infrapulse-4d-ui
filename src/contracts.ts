/** Contract: exact normalized score arrays, nullable missing observations, no generated metrics in UI. */
export const METHODS=["Z-score","EWMA","MAD","Isolation Forest"] as const;
export type Method=typeof METHODS[number];
export type Maybe=number|null;
export interface Run {id:string; scenario:string; flag:string; title:string; target:string; signal:string; start:number; train_end:number; test_start:number; end:number; onset:number; fault_end:number; recovery_end:number; step:number; source_kind:string; note:string}
export interface NodeInfo {id:string;name:string;tier:number;lane:number;kind:string}
export interface Topology {schema_version:number;kind:string;source:string;note:string;nodes:NodeInfo[];edges:{source:string;target:string}[]}
export interface Telemetry {id:string;timestamps:number[];series:{service:string;metric:string;unit:string;values:Maybe[]}[]}
export interface ServiceScores {id:string;labels:Maybe[];splits:string[];methods:Record<Method,{threshold:number;scores:Maybe[]}>}
export interface ScoreRun {id:string;timestamps:number[];services:ServiceScores[]}
export interface Confusion {tp:number;fp:number;fn:number;tn:number;precision:Maybe;recall:Maybe;f1:Maybe;fpr:Maybe;eligible:number}
export interface SummaryRow extends Confusion {method:Method;detected:number;incidents:number;median_delay_seconds:Maybe;abstained:number;roc: [number,number][];pr:[number,number][];roc_auc:number;average_precision:number}
export interface ScenarioRow extends Confusion {run_id:string;scenario:string;method:Method;delay_seconds:Maybe;abstained:number}
export interface Summary {schema_version:number;threshold:number;aggregate:SummaryRow[];scenarios:ScenarioRow[];notes:string}
export interface Quality {status:string;observed:number;expected:number;missing:number;input_rows:number;input_sha256:string;source_kind:string;exceptions:Record<string,number>;blocking:string[];cross_engine:{status:string;checked_windows:number;exact_counts:boolean;rtol:number;atol:number;max_abs_delta:Record<string,number>};coverage:{run_id:string;service:string;metric:string;split:string;expected:number;observed:number;gaps:number;coverage:number}[]}
export interface Performance {kind:string;note:string;methods:{method:Method;wall_ms:number;scored_windows:number;ms_per_window:number;peak_rss_mib:number;baseline_rss_mib:number;rss_increase_mib:number}[]}
export interface Manifest {schema_version:number;input_sha256:string;source_kind:string;artifacts:Record<string,string>;note:string}
export interface Lab {topology:Topology; source:{schema_version:number;source_kind:string;source_note:string;runs:Run[];telemetry:Telemetry[]};scores:{schema_version:number;runs:ScoreRun[]};summary:Summary;quality:Quality;performance:Performance;manifest:Manifest;manifestHash:string;flagd:unknown;sql:{files:{name:string;sql:string}[]}}
const files=["topology.json","telemetry_timeseries.json","detector_scores.json","roc_pareto_summary.json","quality_report.json","demo.flagd.json","sql_inspector.json"] as const;
const hash=async(bytes:ArrayBuffer)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))).map(b=>b.toString(16).padStart(2,"0")).join("");
async function fetchBytes(name:string) {
 const res=await fetch(import.meta.env.BASE_URL+"exports/"+name);
 if(!res.ok)throw new Error("Missing export: "+name);
 return res.arrayBuffer();
}
export function validateLab(lab:Lab){
 if(lab.manifest.schema_version!==2||lab.source.schema_version!==2||lab.scores.schema_version!==2||lab.summary.schema_version!==2)throw Error("Incompatible export schema");
 if(lab.source.source_kind!==lab.manifest.source_kind||lab.quality.source_kind!==lab.source.source_kind||lab.quality.input_sha256!==lab.manifest.input_sha256||!lab.quality.status.startsWith("PASS"))throw Error("Provenance or quality gate mismatch");
 for(const r of lab.source.runs){
  const scores=lab.scores.runs.find(x=>x.id===r.id),telemetry=lab.source.telemetry.find(x=>x.id===r.id);
  if(!scores||!telemetry||scores.timestamps.length!==telemetry.timestamps.length||scores.timestamps.some((t,i)=>t!==telemetry.timestamps[i]))throw Error("Run alignment mismatch");
  const n=scores.timestamps.length;
  for(const s of scores.services){
   if(s.labels.length!==n||s.splits.length!==n||METHODS.some(m=>!s.methods[m]||s.methods[m].scores.length!==n||s.methods[m].scores.some(v=>v!==null&&!Number.isFinite(v))))throw Error("Malformed score series");
  }
  if(telemetry.series.some(s=>s.values.length!==n||s.values.some(v=>v!==null&&!Number.isFinite(v))))throw Error("Malformed telemetry");
 }
 return lab;
}
export async function loadLab():Promise<Lab>{
 if(!crypto.subtle)throw Error("SHA-256 verifier requires localhost or HTTPS.");
 const mb=await fetchBytes("manifest_sha256.json");
 const manifest=JSON.parse(new TextDecoder().decode(mb)) as Manifest;
 const data:Record<string,unknown>={};
 await Promise.all(files.map(async n=>{
   const bytes=await fetchBytes(n),actual=await hash(bytes);
   if(actual!==manifest.artifacts[n])throw Error("SHA-256 mismatch: "+n);
   data[n]=JSON.parse(new TextDecoder().decode(bytes));
 }));
 const perfBytes=await fetchBytes("performance.json");
 const perfChecksum=JSON.parse(new TextDecoder().decode(await fetchBytes("performance.sha256.json"))) as {sha256:string};
 if(await hash(perfBytes)!==perfChecksum.sha256)throw Error("Runtime artifact SHA-256 mismatch");
 const performance=JSON.parse(new TextDecoder().decode(perfBytes)) as Performance;
 return validateLab({manifest,manifestHash:await hash(mb),performance,
 topology:data["topology.json"] as Topology,source:data["telemetry_timeseries.json"] as Lab["source"],scores:data["detector_scores.json"] as Lab["scores"],summary:data["roc_pareto_summary.json"] as Summary,quality:data["quality_report.json"] as Quality,flagd:data["demo.flagd.json"],sql:data["sql_inspector.json"] as Lab["sql"]});
}
