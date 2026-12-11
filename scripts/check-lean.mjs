import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import {audit,DEMOS} from "../dist/audit.mjs";
import {leanFile} from "../dist/casefile.mjs";

const reverse=audit(DEMOS.reverse.text).checks[0].model;
const forward=audit(DEMOS.forward.text).checks[0].model;
const inconsistent={...reverse,premises:[{ref:"S004",formula:"A"},{ref:"S005",formula:"¬A"}]};
const compound={symbols:[{symbol:"A",label:"事実A"},{symbol:"B",label:"事実B"},{symbol:"C",label:"事実C"}],premises:[{ref:"S001",formula:"(A ∨ B) → C"},{ref:"S002",formula:"A ∧ ¬B"}],conclusion:{ref:"S003",formula:"C"}};
const dir=await mkdtemp(join(tmpdir(),"handoku-lean-"));
try{
  for(const [name,model] of Object.entries({reverse,forward,inconsistent,compound})){
    const path=join(dir,name+".lean");
    await writeFile(path,leanFile(model),"utf8");
    const r=spawnSync("lean",[path],{stdio:"inherit"});
    if(r.error)throw Error("Lean 4 is required for this check. "+r.error.message);
    if(r.status!==0)throw Error("Lean rejected "+name+".lean");
    console.log("Lean accepted "+name+".lean");
  }
}finally{await rm(dir,{recursive:true,force:true});}

