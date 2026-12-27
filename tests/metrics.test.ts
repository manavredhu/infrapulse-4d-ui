import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {validateLab,type Lab} from "../src/contracts";
import {calculate} from "../src/metrics";
const raw=(name:string)=>readFileSync(new URL("../public/exports/"+name,import.meta.url));
const read=(name:string)=>JSON.parse(raw(name).toString("utf8"));
const lab=validateLab({
 topology:read("topology.json"),source:read("telemetry_timeseries.json"),scores:read("detector_scores.json"),summary:read("roc_pareto_summary.json"),quality:read("quality_report.json"),manifest:read("manifest_sha256.json"),manifestHash:"test",flagd:read("demo.flagd.json"),performance:read("performance.json"),sql:read("sql_inspector.json")
} as Lab);
test("all emitted bytes match SHA-256",()=>{for(const [name,sha] of Object.entries(lab.manifest.artifacts))assert.equal(createHash("sha256").update(raw(name)).digest("hex"),sha);assert.equal(createHash("sha256").update(raw("performance.json")).digest("hex"),read("performance.sha256.json").sha256)});
test("heldout operating point exactly matches pipeline",()=>{for(const r of calculate(lab,1)){const ref=lab.summary.aggregate.find(m=>m.method===r.method)!;for(const k of ["tp","fp","tn","fn","f1","precision","recall","fpr","abstained","detected","median_delay_seconds"] as const)assert.equal(r[k],ref[k],r.method+" "+k)}});
test("run-specific metrics match Python and SQL",()=>{for(const run of lab.source.runs)for(const r of calculate(lab,1,run.id)){const ref=lab.summary.scenarios.find(s=>s.method===r.method&&s.run_id===run.id)!;assert.equal(r.f1,ref.f1);assert.equal(r.delays[0].delay,ref.delay_seconds);assert.equal(r.fp,ref.fp)}});
test("false positive count decreases monotonically with threshold",()=>{const lo=calculate(lab,.2),hi=calculate(lab,3);lo.forEach((r,i)=>{assert.ok(r.fp>=hi[i].fp);assert.equal(r.eligible,hi[i].eligible)})});
test("missing samples remain abstentions and invalid thresholds fail",()=>{assert.equal(calculate(lab,1)[0].abstained,49);assert.throws(()=>calculate(lab,NaN));assert.throws(()=>calculate(lab,-1))});
test("schema drift rejected",()=>{assert.throws(()=>validateLab({...lab,manifest:{...lab.manifest,schema_version:99}}))});
