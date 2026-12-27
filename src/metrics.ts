import {METHODS,type Lab,type Method,type Confusion,type Maybe} from "./contracts";
const ratio=(a:number,b:number):Maybe=>b?a/b:null;
export const percent=(n:Maybe,d=1)=>n===null?"—":(n*100).toFixed(d)+"%";
export const fmt=(n:Maybe,d=2)=>n===null?"—":n.toFixed(d);
export const int=(n:number)=>n.toLocaleString("en-US");
export function calculate(lab:Lab,threshold:number,runId?:string){
 if(!Number.isFinite(threshold)||threshold<0)throw new Error("Invalid sensitivity");
 return METHODS.map(method=>{
  let tp=0,fp=0,fn=0,tn=0,abstained=0;
  const delays:{id:string;delay:Maybe}[]=[];
  for(const r of lab.source.runs.filter(r=>!runId||r.id===runId)){
   const run=lab.scores.runs.find(s=>s.id===r.id)!;
   let delay:Maybe=null;
   for(const svc of run.services)for(let i=0;i<run.timestamps.length;i++){
    const label=svc.labels[i],score=svc.methods[method].scores[i];
    if(svc.splits[i]!=="test"||label===null)continue;
    if(score===null){abstained++;continue;}
    const alarm=score>threshold;
    if(label===1){if(alarm){tp++;const d=run.timestamps[i]-r.onset;if(delay===null||d<delay)delay=d;}else fn++;}
    else if(alarm)fp++;else tn++;
   }
   delays.push({id:r.id,delay});
  }
  const ds=delays.flatMap(x=>x.delay===null?[]:[x.delay]).sort((a,b)=>a-b);
  const n=ds.length,median=n?(ds[Math.floor((n-1)/2)]+ds[Math.floor(n/2)])/2:null;
  const confusion:Confusion={tp,fp,fn,tn,precision:ratio(tp,tp+fp),recall:ratio(tp,tp+fn),f1:ratio(2*tp,2*tp+fp+fn),fpr:ratio(fp,fp+tn),eligible:tp+fp+fn+tn};
  return {...confusion,method,abstained,delays,detected:n,incidents:delays.length,median_delay_seconds:median};
 });
}
export const METHOD_COLORS:Record<Method,string>={"Z-score":"#B0D1E0","EWMA":"#6f9be2","MAD":"#ACDED0","Isolation Forest":"#EA9A4C"};
export const utc=(ts:number)=>new Date(ts*1000).toISOString().slice(11,19)+" UTC";
