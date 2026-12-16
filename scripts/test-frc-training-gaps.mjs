// FRC 培訓缺口主線後端測試：配電氣動/比賽實務/公關行政白名單、簽核不可自過、
// 總覽與排行榜/徽章計入。用 node:sqlite 模擬 D1，不連正式環境。
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { applyAuthMigration, seedSession, authHeaders } from "./auth-test-helper.mjs";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed=0, failed=0;
const check=(n,ok,d="")=>{ if(ok){passed++;console.log(`  ✓ ${n}${d?" — "+d:""}`)} else {failed++;console.log(`  ✗ ${n}${d?" — "+d:""}`)} };
const db=new DatabaseSync(":memory:");
for(const f of ["0001_init.sql","0002_team.sql","0003_oj.sql","0004_robot_code.sql","0007_indexes.sql","0008_features.sql","0009_tracks.sql","0019_training_gap_tracks.sql"]) db.exec(readFileSync(join(root,"migrations",f),"utf8"));
applyAuthMigration(db,root);
const env={DB:{prepare(sql){const stmt=db.prepare(sql);const bound=(...p)=>({run(){const i=stmt.run(...p);return{success:true,meta:{changes:i.changes}}},all(){return{results:stmt.all(...p)}},first(){const r=stmt.get(...p);return r===undefined?null:r}});return{bind:(...p)=>bound(...p),run:()=>bound().run(),all:()=>bound().all(),first:()=>bound().first()}}}};
const now=new Date().toISOString();
for(const [id,name,role] of [["u1","學員","student"],["o1","幹部","student"]]){
 db.prepare("INSERT INTO profiles (id,name,email,role,created_at) VALUES (?,?,?,?,?)").run(id,name,`${id}@test.local`,role,now); seedSession(db,id);
}
db.prepare("INSERT INTO team_members (profile_id,team_role,updated_at) VALUES ('o1','officer',?)").run(now);
async function call(method,path,body,pid){const res=await worker.fetch(new Request("https://test.local"+path,{method,headers:{"Content-Type":"application/json",...(pid?authHeaders(pid):{})},body:body===undefined?undefined:JSON.stringify(body)}),env);let data=null;try{data=await res.json()}catch{} return{status:res.status,data}}
for(const [track,lessonId] of [["electrical","electrical-1"],["competition","competition-1"],["outreach","outreach-1"]]){
 const r=await call("PUT","/api/tracks/progress",{track,lessonId,passed:true},"u1");
 check(`${track} 進度可寫入`,r.status===200&&r.data.record.passed===true,`status=${r.status}`);
}
for(const [track,lessonId] of [["electrical","electrical-9"],["competition","competition-9"],["outreach","outreach-7"],["electrical","competition-1"]]){
 const r=await call("PUT","/api/tracks/progress",{track,lessonId,passed:true},"u1");
 check(`假課 ${track}/${lessonId} 拒絕`,r.status===400,`status=${r.status}`);
}
for(const [track,lessonId] of [["electrical","electrical-3"],["competition","competition-4"],["outreach","outreach-2"]]){
 const r=await call("PUT","/api/tracks/progress",{track,lessonId,passed:true},"u1");
 check(`簽核課 ${lessonId} 不可自過`,r.status===403,`status=${r.status}`);
 const s=await call("POST","/api/tracks/signoff",{track,lessonId,content:"實作證據說明"},"u1");
 check(`簽核課 ${lessonId} 可提交`,s.status===201,`status=${s.status}`);
}
db.exec(readFileSync(join(root,"migrations","0019_training_gap_tracks.sql"),"utf8"));
check("migration 重跑保留既有進度",db.prepare("SELECT COUNT(*) c FROM track_progress WHERE profile_id='u1' AND status='passed'").get().c===3);
const prog=await call("GET","/api/tracks/progress",undefined,"u1");
check("自己進度含三條新主線彙總",prog.data.summary.electrical.passed===1&&prog.data.summary.competition.passed===1&&prog.data.summary.outreach.passed===1);
const ov=await call("GET","/api/admin/tracks-overview",undefined,"o1");
const stu=ov.data.students.find(s=>s.profileId==="u1");
check("幹部總覽含新主線與待簽核",ov.status===200&&stu.electrical.passed===1&&stu.competition.passed===1&&stu.outreach.passed===1&&stu.pendingSignoffs===3,JSON.stringify(stu));
const lb=await call("GET","/api/leaderboard",undefined,"u1");
check("排行榜計入新主線分數與欄位",lb.data.me.electricalPassed===1&&lb.data.me.competitionPassed===1&&lb.data.me.outreachPassed===1&&lb.data.me.score===30,JSON.stringify(lb.data.me));
check("新主線徽章已發", ["electrical-1","competition-1","outreach-1"].every(id=>lb.data.me.badges.includes(id)));
check("badgeDefs 35 個",lb.data.badgeDefs.length===35,`n=${lb.data.badgeDefs.length}`);
console.log(`\nFRC 培訓缺口測試：${passed} 通過，${failed} 失敗`);
process.exit(failed?1:0);
