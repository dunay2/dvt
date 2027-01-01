use anyhow::{anyhow, bail, Context, Result};
use base64::{engine::general_purpose::STANDARD, Engine};
use chrono::{DateTime, Duration, Utc};
use clap::{Parser, Subcommand, ValueEnum};
use petgraph::{algo::toposort, graphmap::DiGraphMap};
use reqwest::{header, Client, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{collections::{BTreeMap, HashMap}, fs, path::{Path, PathBuf}, time::Duration as StdDuration};

#[derive(Parser)]
#[command(name = "metaraven", version, about = "Deterministic GitHub Actions measurement")]
struct Cli { #[command(subcommand)] command: Command }
#[derive(Subcommand)]
enum Command {
    Ci { #[command(subcommand)] command: CiCommand },
}
#[derive(Subcommand)]
enum CiCommand {
    Collect { #[arg(long)] repo: String, #[arg(long, default_value_t = 30)] days: i64, #[arg(long, default_value = "metaraven-ci-snapshot.json")] out: PathBuf, #[arg(long, env = "GITHUB_TOKEN")] token: Option<String> },
    Analyze { #[arg(long)] snapshot: PathBuf, #[arg(long, default_value = "metaraven-ci-analysis.json")] out: PathBuf },
    Report { #[arg(long)] analysis: PathBuf, #[arg(long, value_enum, default_value_t = Format::Markdown)] format: Format, #[arg(long)] out: Option<PathBuf> },
    Compare { #[arg(long)] base: PathBuf, #[arg(long)] head: PathBuf, #[arg(long, default_value = "metaraven-ci-comparison.md")] out: PathBuf },
}
#[derive(Clone, Copy, ValueEnum)]
enum Format { Markdown, Json, Mermaid }

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Snapshot {
    schema_version: u32, repository: String, collected_at: DateTime<Utc>,
    window_start: DateTime<Utc>, window_end: DateTime<Utc>, complete: bool,
    warnings: Vec<String>, runs: Vec<RunRecord>, digest: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
struct RunRecord {
    id: u64, attempt: u64, name: String, workflow_path: Option<String>, sha: String,
    event: String, status: String, conclusion: Option<String>, html_url: String,
    created_at: Option<DateTime<Utc>>, started_at: Option<DateTime<Utc>>,
    completed_at: Option<DateTime<Utc>>, updated_at: Option<DateTime<Utc>>, jobs_complete: bool, jobs: Vec<JobRecord>,
    workflow_yaml: Option<String>, workflow_yaml_resolved: bool,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
struct JobRecord {
    id: u64, name: String, status: String, conclusion: Option<String>,
    started_at: Option<DateTime<Utc>>, completed_at: Option<DateTime<Utc>>,
    html_url: String, steps: Vec<StepRecord>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
struct StepRecord {
    name: String, status: String, conclusion: Option<String>,
    started_at: Option<DateTime<Utc>>, completed_at: Option<DateTime<Utc>>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Analysis {
    schema_version: u32, snapshot_digest: String, repository: String,
    run_count: usize, complete_run_count: usize, partial_run_count: usize,
    success_count: usize, failure_count: usize, cancelled_count: usize,
    wall_seconds: Stats, runner_seconds: Stats, job_seconds: Stats,
    critical_path_seconds: Stats, critical_path_unknown: usize,
    runs: Vec<RunAnalysis>, warnings: Vec<String>, digest: String,
}
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct Stats { n: usize, mean: Option<f64>, median: Option<f64>, variance_population: Option<f64>, p50: Option<f64>, p95: Option<f64>, min: Option<f64>, max: Option<f64> }
#[derive(Debug, Clone, Serialize, Deserialize)]
struct RunAnalysis { id: u64, attempt: u64, name: String, conclusion: Option<String>, wall_seconds: Option<f64>, runner_seconds: Option<f64>, critical_path_seconds: Option<f64>, graph_complete: bool, jobs: usize, job_summaries: Vec<JobSummary>, unresolved_dependencies: Vec<String>, url: String }

#[derive(Debug, Clone, Serialize, Deserialize)]
struct JobSummary { id: u64, name: String, duration_seconds: Option<f64>, conclusion: Option<String>, url: String }

#[derive(Deserialize)]
struct RunsResponse { workflow_runs: Vec<Value> }
#[derive(Deserialize)]
struct JobsResponse { jobs: Vec<Value>, total_count: Option<usize> }

fn parse_time(v: &Value, key: &str) -> Option<DateTime<Utc>> {
    v.get(key)?.as_str()?.parse::<DateTime<Utc>>().ok()
}
fn strv(v: &Value, key: &str) -> String { v.get(key).and_then(Value::as_str).unwrap_or_default().to_string() }
fn optstr(v: &Value, key: &str) -> Option<String> { v.get(key).and_then(Value::as_str).map(str::to_string) }
fn optu64(v: &Value, key: &str) -> Option<u64> { v.get(key).and_then(Value::as_u64) }
fn elapsed(a: Option<DateTime<Utc>>, b: Option<DateTime<Utc>>) -> Option<f64> {
    let (a,b)=(a?,b?); let ms=(b-a).num_milliseconds(); if ms < 0 { None } else { Some(ms as f64/1000.0) }
}
fn canonical_digest<T: Serialize>(value: &T) -> Result<String> {
    let bytes=serde_json::to_vec(value)?; Ok(hex::encode(Sha256::digest(bytes)))
}
fn api_client(token: Option<&str>) -> Result<Client> {
    let mut h=header::HeaderMap::new();
    h.insert(header::ACCEPT, header::HeaderValue::from_static("application/vnd.github+json"));
    h.insert(header::USER_AGENT, header::HeaderValue::from_static("metaraven-ci/0.1"));
    if let Some(t)=token { h.insert(header::AUTHORIZATION, header::HeaderValue::from_str(&format!("Bearer {t}"))?); }
    Ok(Client::builder().default_headers(h).timeout(StdDuration::from_secs(30)).build()?)
}
async fn get_json(client:&Client,url:&str)->Result<Value>{
    let mut delay=1u64;
    for attempt in 0..4 {
        let response=client.get(url).send().await.with_context(||format!("GET {url}"))?;
        if response.status()==StatusCode::FORBIDDEN || response.status()==StatusCode::TOO_MANY_REQUESTS {
            if attempt==3 { bail!("GitHub rate limit exhausted for {url}"); }
            tokio::time::sleep(StdDuration::from_secs(delay)).await; delay*=2; continue;
        }
        let response=response.error_for_status().with_context(||format!("GitHub rejected {url}"))?;
        return Ok(response.json::<Value>().await?);
    }
    bail!("retry budget exhausted")
}
async fn collect(repo:String,days:i64,out:PathBuf,token:Option<String>)->Result<()> {
    if days<=0 || days>90 { bail!("--days must be in 1..=90 for this bounded collector"); }
    let parts:Vec<&str>=repo.split('/').collect(); if parts.len()!=2 || parts.iter().any(|p|p.is_empty()){bail!("--repo must be owner/name");}
    let client=api_client(token.as_deref())?; let end=Utc::now(); let start=end-Duration::days(days);
    let mut page=1; let mut raw_runs=Vec::new(); let mut warnings=Vec::new(); let mut complete=true;
    loop {
        let url=format!("https://api.github.com/repos/{repo}/actions/runs?per_page=100&page={page}&created=%3E={}",start.format("%Y-%m-%d"));
        let body=get_json(&client,&url).await?;
        let response:RunsResponse=serde_json::from_value(body.clone()).context("invalid workflow runs response")?;
        let count=response.workflow_runs.len(); raw_runs.extend(response.workflow_runs);
        let total=body.get("total_count").and_then(Value::as_u64).unwrap_or(0) as usize;
        if count<100 || raw_runs.len()>=total { break; }
        page+=1; if page>1000 { complete=false; warnings.push("pagination safety limit reached".into()); break; }
    }
    let mut runs=Vec::new();
    for raw in raw_runs {
        let created=parse_time(&raw,"created_at");
        if created.is_some_and(|t|t<start || t>=end) {continue;}
        let id=optu64(&raw,"id").ok_or_else(||anyhow!("run missing id"))?;
        let attempt=optu64(&raw,"run_attempt").unwrap_or(1);
        let mut raw_jobs=Vec::new(); let mut jobs_page=1usize; let mut expected=None; let mut jobs_fetch_ok=true;
        loop {
            let jobs_url=format!("https://api.github.com/repos/{repo}/actions/runs/{id}/attempts/{attempt}/jobs?per_page=100&page={jobs_page}");
            match get_json(&client,&jobs_url).await {
                Ok(body)=>match serde_json::from_value::<JobsResponse>(body) {
                    Ok(response)=>{ expected=expected.or(response.total_count); let count=response.jobs.len(); raw_jobs.extend(response.jobs); if count<100 || expected.is_some_and(|n|raw_jobs.len()>=n){break;} jobs_page+=1; if jobs_page>1000 {jobs_fetch_ok=false;warnings.push(format!("run {id} jobs pagination safety limit reached"));break;} },
                    Err(e)=>{jobs_fetch_ok=false;warnings.push(format!("run {id} jobs response invalid: {e}"));break;}
                },
                Err(e)=>{jobs_fetch_ok=false;warnings.push(format!("run {id} jobs unavailable: {e}"));break;}
            }
        }
        let expected=expected.unwrap_or(raw_jobs.len());
        let mut jobs=Vec::new();
        for j in raw_jobs {
            let steps=j.get("steps").and_then(Value::as_array).cloned().unwrap_or_default().into_iter().map(|s|StepRecord{
                name:strv(&s,"name"),status:strv(&s,"status"),conclusion:optstr(&s,"conclusion"),
                started_at:parse_time(&s,"started_at"),completed_at:parse_time(&s,"completed_at")
            }).collect();
            jobs.push(JobRecord{id:optu64(&j,"id").unwrap_or(0),name:strv(&j,"name"),status:strv(&j,"status"),conclusion:optstr(&j,"conclusion"),started_at:parse_time(&j,"started_at"),completed_at:parse_time(&j,"completed_at"),html_url:strv(&j,"html_url"),steps});
        }
        let jobs_complete=jobs_fetch_ok && jobs.len()==expected;
        if !jobs_complete {complete=false;warnings.push(format!("run {id} returned {} of {expected} jobs",jobs.len()));}
        let workflow_path=optstr(&raw,"path").map(|p|p.split_once("@refs/").map(|(head,_)|head.to_string()).unwrap_or(p));
        let sha=strv(&raw,"head_sha");
        let workflow_yaml=if let Some(path)=workflow_path.as_deref().and_then(|p|p.strip_prefix(".github/workflows/")) {
            let url=format!("https://api.github.com/repos/{repo}/contents/.github/workflows/{}?ref={sha}",url::form_urlencoded::byte_serialize(path.as_bytes()).collect::<String>());
            match get_json(&client,&url).await {Ok(v)=>v.get("content").and_then(Value::as_str).and_then(|s|STANDARD.decode(s.replace('\n',"")).ok()).and_then(|b|String::from_utf8(b).ok()),Err(e)=>{warnings.push(format!("run {id} workflow YAML unresolved: {e}"));None}}
        } else {None};
        let workflow_yaml_resolved=workflow_yaml.is_some();
        if !workflow_yaml_resolved {warnings.push(format!("run {id} workflow definition unavailable; dependency graph may be incomplete"));}
        runs.push(RunRecord{id,attempt,name:strv(&raw,"name"),workflow_path,sha,event:strv(&raw,"event"),status:strv(&raw,"status"),conclusion:optstr(&raw,"conclusion"),html_url:strv(&raw,"html_url"),created_at:created,started_at:parse_time(&raw,"run_started_at"),completed_at:parse_time(&raw,"completed_at"),updated_at:parse_time(&raw,"updated_at"),jobs_complete,jobs,workflow_yaml,workflow_yaml_resolved});
    }
    runs.sort_by_key(|r|(r.id,r.attempt));
    let mut snapshot=Snapshot{schema_version:1,repository:repo,collected_at:Utc::now(),window_start:start,window_end:end,complete,warnings,runs,digest:String::new()};
    snapshot.digest=canonical_digest(&json!({"schema_version":snapshot.schema_version,"repository":snapshot.repository,"window_start":snapshot.window_start,"window_end":snapshot.window_end,"runs":snapshot.runs}))?;
    fs::write(&out,serde_json::to_vec_pretty(&snapshot)?)?;
    println!("snapshot={} runs={} complete={} digest={}",out.display(),snapshot.runs.len(),snapshot.complete,snapshot.digest);
    Ok(())
}
fn stats(values:&[f64])->Stats{
    if values.is_empty(){return Stats::default();}
    let mut x=values.to_vec();x.sort_by(f64::total_cmp);let n=x.len();let mean=x.iter().sum::<f64>()/n as f64;
    let variance=x.iter().map(|v|(v-mean).powi(2)).sum::<f64>()/n as f64;
    let q=|p:f64|{let h=(n-1) as f64*p;let lo=h.floor() as usize;let hi=h.ceil() as usize;x[lo]+(h-lo as f64)*(x[hi]-x[lo])};
    Stats{n,mean:Some(mean),median:Some(q(0.5)),variance_population:Some(variance),p50:Some(q(0.5)),p95:Some(q(0.95)),min:x.first().copied(),max:x.last().copied()}
}
fn graph_critical(run:&RunRecord)->(Option<f64>,bool,Vec<String>){
    let Some(yaml)=run.workflow_yaml.as_deref() else{return(None,false,vec!["workflow YAML unavailable".into()]);};
    let parsed:serde_yaml::Value=match serde_yaml::from_str(yaml){Ok(v)=>v,Err(e)=>return(None,false,vec![format!("workflow YAML parse failed: {e}")] )};
    let Some(jobs)=parsed.get("jobs").and_then(serde_yaml::Value::as_mapping) else{return(None,false,vec!["jobs mapping unavailable".into()]);};
    let mut graph=DiGraphMap::<usize,f64>::new();
    let mut name_to_index=HashMap::new();
    let mut durations=HashMap::new();
    let mut unresolved=Vec::new();
    let mut matched=vec![false;run.jobs.len()];
    let mut ambiguous=HashMap::<String,usize>::new();
    for (idx,job) in run.jobs.iter().enumerate(){
        graph.add_node(idx);
        if name_to_index.insert(job.name.clone(),idx).is_some(){
            ambiguous.insert(job.name.clone(),idx);
            unresolved.push(format!("API job display name '{}' is ambiguous",job.name));
        }
        durations.insert(idx,elapsed(job.started_at,job.completed_at));
    }
    for name in ambiguous.keys(){name_to_index.remove(name);}
    for (job_id,definition) in jobs {
        let id=job_id.as_str().unwrap_or_default();
        let needs=definition.get("needs");
        let deps:Vec<String>=match needs {
            Some(serde_yaml::Value::String(s))=>vec![s.clone()],
            Some(serde_yaml::Value::Sequence(xs))=>xs.iter().filter_map(|x|x.as_str().map(str::to_string)).collect(),
            _=>vec![]
        };
        if let Some(target)=name_to_index.get(id).copied(){
            matched[target]=true;
            for dep in deps {
                if let Some(source)=name_to_index.get(&dep).copied(){
                    graph.add_edge(source,target,0.0);
                } else {
                    unresolved.push(format!("{id} needs {dep}: API job name did not resolve to YAML job id"));
                }
            }
        } else {
            unresolved.push(format!("workflow job id {id} did not resolve uniquely to an API job"));
        }
    }
    for (idx,was_matched) in matched.iter().enumerate(){
        if !was_matched {
            unresolved.push(format!("executed API job '{}' has no unique workflow definition",run.jobs[idx].name));
        }
    }
    let order=match toposort(&graph,None){
        Ok(o)=>o,
        Err(_)=>return(None,false,vec!["dependency cycle detected".into()])
    };
    if !unresolved.is_empty() || !run.jobs_complete || !run.workflow_yaml_resolved{
        return(None,false,unresolved);
    }
    let mut best:HashMap<usize,f64>=HashMap::new();
    for node in order {
        let d=match durations.get(&node).copied().flatten(){
            Some(v)=>v,
            None=>return(None,false,vec![format!("job {} has invalid timestamps",run.jobs[node].name)])
        };
        let predecessor=graph.neighbors_directed(node,petgraph::Direction::Incoming)
            .filter_map(|p|best.get(&p).copied()).fold(0.0,f64::max);
        best.insert(node,predecessor+d);
    }
    (best.values().copied().reduce(f64::max),true,unresolved)
}

fn analyze(snapshot:Snapshot,out:PathBuf)->Result<()>{
    let mut wall=Vec::new();let mut runner=Vec::new();let mut jobtimes=Vec::new();let mut cps=Vec::new();let mut runs=Vec::new();let mut success=0;let mut failure=0;let mut cancelled=0;let mut complete=0;let mut partial=0;let mut unknown_cp=0;
    for r in &snapshot.runs {
        let w=elapsed(r.started_at,r.completed_at).filter(|_|r.status=="completed");
        if let Some(v)=w{wall.push(v);}
        let mut jt=0.0;let mut all_jobs_valid=true;
        for j in &r.jobs {match elapsed(j.started_at,j.completed_at){Some(v)=>{jt+=v;jobtimes.push(v)},None=>all_jobs_valid=false}}
        let rt=if all_jobs_valid && r.jobs_complete {Some(jt)} else {None};if let Some(v)=rt{runner.push(v);}
        let (cp,graph_complete,unresolved)=graph_critical(r);if let Some(v)=cp{cps.push(v)}else{unknown_cp+=1;}
        match r.conclusion.as_deref(){Some("success")=>success+=1,Some("failure"|"timed_out")=>failure+=1,Some("cancelled")=>cancelled+=1,_=>{}}
        if r.jobs_complete&&r.workflow_yaml_resolved{complete+=1}else{partial+=1;}
        runs.push(RunAnalysis{id:r.id,attempt:r.attempt,name:r.name.clone(),conclusion:r.conclusion.clone(),wall_seconds:w,runner_seconds:rt,critical_path_seconds:cp,graph_complete,jobs:r.jobs.len(),job_summaries:r.jobs.iter().map(|j|JobSummary{id:j.id,name:j.name.clone(),duration_seconds:elapsed(j.started_at,j.completed_at),conclusion:j.conclusion.clone(),url:j.html_url.clone()}).collect(),unresolved_dependencies:unresolved,url:r.html_url.clone()});
    }
    let mut a=Analysis{schema_version:1,snapshot_digest:snapshot.digest,repository:snapshot.repository,run_count:snapshot.runs.len(),complete_run_count:complete,partial_run_count:partial,success_count:success,failure_count:failure,cancelled_count:cancelled,wall_seconds:stats(&wall),runner_seconds:stats(&runner),job_seconds:stats(&jobtimes),critical_path_seconds:stats(&cps),critical_path_unknown:unknown_cp,runs,warnings:snapshot.warnings,digest:String::new()};
    a.digest=canonical_digest(&json!({"schema_version":a.schema_version,"snapshot_digest":a.snapshot_digest,"repository":a.repository,"runs":a.runs,"wall":a.wall_seconds,"runner":a.runner_seconds,"critical":a.critical_path_seconds}))?;
    fs::write(&out,serde_json::to_vec_pretty(&a)?)?;println!("analysis={} runs={} digest={}",out.display(),a.run_count,a.digest);Ok(())
}
fn fmt(v:Option<f64>)->String{v.map(|x|format!("{x:.2} s")).unwrap_or_else(||"UNKNOWN".into())}
struct GenerateCiReport<'a> {
    analysis: &'a Analysis,
    format: Format,
}

impl<'a> GenerateCiReport<'a> {
    fn new(analysis: &'a Analysis, format: Format) -> Self {
        Self { analysis, format }
    }

    fn execute(&self) -> String {
        match self.format {
            Format::Markdown => render_markdown(self.analysis),
            Format::Json => serde_json::to_string_pretty(self.analysis)
                .expect("serializing an in-memory analysis cannot fail"),
            Format::Mermaid => render_mermaid(self.analysis),
        }
    }
}

fn render_markdown(a:&Analysis)->String{
    let mut s=format!("# MetaRaven CI Report\n\n- Repository: {}\n- Runs: {}\n- Snapshot: {}\n- Complete/partial runs: {}/{}\n- Success/failure/cancelled: {}/{}/{}\n\n| Metric | n | Mean | P50 | P95 |\n|---|---:|---:|---:|---:|\n",a.repository,a.run_count,a.snapshot_digest,a.complete_run_count,a.partial_run_count,a.success_count,a.failure_count,a.cancelled_count);
    for (n,m) in [("Wall time",&a.wall_seconds),("Runner time",&a.runner_seconds),("Job duration",&a.job_seconds),("Critical path",&a.critical_path_seconds)]{s.push_str(&format!("| {n} | {} | {} | {} | {} |\n",m.n,fmt(m.mean),fmt(m.p50),fmt(m.p95)));}
    let mut slowest: Vec<&RunAnalysis> = a.runs.iter().collect();
    slowest.sort_by(|left, right| {
        right.wall_seconds.unwrap_or(f64::NEG_INFINITY)
            .total_cmp(&left.wall_seconds.unwrap_or(f64::NEG_INFINITY))
            .then_with(|| left.id.cmp(&right.id))
            .then_with(|| left.attempt.cmp(&right.attempt))
    });
    s.push_str("\n## Slowest runs\n\n| Run | Workflow | Wall time | Conclusion |\n|---:|---|---:|---|\n");
    for run in slowest.iter().take(10) {
        s.push_str(&format!(
            "| [{}]({}) | {} | {} | {} |\n",
            run.id,
            run.url,
            run.name.replace('|', "\\\\|"),
            fmt(run.wall_seconds),
            run.conclusion.as_deref().unwrap_or("UNKNOWN")
        ));
    }
    let mut slowest_jobs: Vec<(&RunAnalysis, &JobSummary)> = a.runs.iter().flat_map(|run| run.job_summaries.iter().map(move |job| (run, job))).filter(|(_, job)| job.duration_seconds.is_some()).collect();
    slowest_jobs.sort_by(|left, right| right.1.duration_seconds.unwrap().total_cmp(&left.1.duration_seconds.unwrap()).then_with(|| left.1.id.cmp(&right.1.id)));
    s.push_str("\n## Slowest jobs\n\n| Job | Workflow run | Duration | Conclusion |\n|---|---:|---:|---:|\n");
    for (run, job) in slowest_jobs.iter().take(10) { s.push_str(&format!("| [{}]({}) | [{}]({}) | {} | {} |\n", job.name, job.url, run.id, run.url, fmt(job.duration_seconds), job.conclusion.as_deref().unwrap_or("UNKNOWN"))); }
    s.push_str(&format!("\nCritical path UNKNOWN for {} runs.\n\n## Run findings\n\n",a.critical_path_unknown));
    for r in &a.runs {if !r.graph_complete||!r.unresolved_dependencies.is_empty(){s.push_str(&format!("- [Run {}]({}) — graph incomplete: {}\n",r.id,r.url,r.unresolved_dependencies.join("; ")));}}
    if !a.warnings.is_empty(){s.push_str("\n## Collection warnings\n");for w in &a.warnings{s.push_str(&format!("- {w}\n"));}}
    s
}
fn render_mermaid(a:&Analysis)->String{
    let mut s=String::from("flowchart TD\n");
    for r in &a.runs {
        let id=format!("run{}",r.id);
        s.push_str(&format!("  {id}[\"{} · {}\"]\n",r.name.replace('"',"'"),r.conclusion.as_deref().unwrap_or("unknown")));
        for warning in &r.unresolved_dependencies {
            s.push_str(&format!("  {id} -.-> u{}[\"{}\"]\n",r.id,warning.replace('"',"'")));
        }
    }
    s
}

fn read_json<T:for<'de>Deserialize<'de>>(p:&Path)->Result<T>{Ok(serde_json::from_slice(&fs::read(p).with_context(||format!("read {}",p.display()))?)?)}
fn compare(base:Analysis,head:Analysis,out:PathBuf)->Result<()>{
    if base.repository!=head.repository {bail!("NOT_COMPARABLE: repositories differ");}
    let delta=|a:Option<f64>,b:Option<f64>|match(a,b){(Some(x),Some(y))=>format!("{:+.2} s",y-x),_=>"UNKNOWN".into()};
    let report=format!("# MetaRaven CI comparison\\n\\nRepository: {}\\n\\n| Metric | Base P50 | Head P50 | Delta |\\n|---|---:|---:|---:|\\n| Wall | {} | {} | {} |\\n| Runner | {} | {} | {} |\\n| Critical path | {} | {} | {} |\\n\\n**Comparability:** preliminary. Repository matches; workflow/event/scope cohort equivalence is not yet established by this initial implementation.\\n",base.repository,fmt(base.wall_seconds.p50),fmt(head.wall_seconds.p50),delta(base.wall_seconds.p50,head.wall_seconds.p50),fmt(base.runner_seconds.p50),fmt(head.runner_seconds.p50),delta(base.runner_seconds.p50,head.runner_seconds.p50),fmt(base.critical_path_seconds.p50),fmt(head.critical_path_seconds.p50),delta(base.critical_path_seconds.p50,head.critical_path_seconds.p50));
    fs::write(&out,report)?;println!("comparison={}",out.display());Ok(())
}
#[tokio::main]
async fn main()->Result<()>{
    match Cli::parse().command {
        Command::Ci{command:CiCommand::Collect{repo,days,out,token}}=>collect(repo,days,out,token).await?,
        Command::Ci{command:CiCommand::Analyze{snapshot,out}}=>{let s:Snapshot=read_json(&snapshot)?;analyze(s,out)?;},
        Command::Ci{command:CiCommand::Report{analysis,format,out}}=>{let a:Analysis=read_json(&analysis)?;let text=GenerateCiReport::new(&a,format).execute();if let Some(p)=out{fs::write(&p,text)?;println!("report={}",p.display());}else{print!("{text}");}},
        Command::Ci{command:CiCommand::Compare{base,head,out}}=>compare(read_json(&base)?,read_json(&head)?,out)?,
    }
    Ok(())
}


#[cfg(test)]
mod tests {
    use super::*;
    fn dt(s:&str)->DateTime<Utc>{s.parse().unwrap()}
    #[test]
    fn percentile_type7_and_population_variance_are_exact(){
        let s=stats(&[1.0,2.0,3.0,4.0,5.0]);
        assert_eq!(s.mean,Some(3.0));
        assert_eq!(s.variance_population,Some(2.0));
        assert_eq!(s.p50,Some(3.0));
        assert!((s.p95.unwrap()-4.8).abs()<1e-10);
    }
    #[test]
    fn missing_workflow_completion_is_unknown_not_updated_at(){
        let r=RunRecord{id:1,attempt:1,name:"ci".into(),workflow_path:None,sha:"abc".into(),event:"pull_request".into(),status:"completed".into(),conclusion:Some("success".into()),html_url:String::new(),created_at:None,started_at:Some(dt("2026-12-23T10:00:00Z")),completed_at:None,updated_at:Some(dt("2026-12-23T10:05:00Z")),jobs_complete:true,jobs:vec![],workflow_yaml:None,workflow_yaml_resolved:false};
        assert_eq!(elapsed(r.started_at,r.completed_at),None);
    }
    #[test]
    fn job_graph_critical_path_respects_parallelism(){
        let yaml=r#"
jobs:
  a: {}
  b: {}
  c:
    needs: [a, b]
"#;
        let run=RunRecord{id:1,attempt:1,name:"ci".into(),workflow_path:Some(".github/workflows/ci.yml".into()),sha:"abc".into(),event:"push".into(),status:"completed".into(),conclusion:Some("success".into()),html_url:String::new(),created_at:None,started_at:None,completed_at:None,updated_at:None,jobs_complete:true,jobs:vec![
            JobRecord{id:1,name:"a".into(),status:"completed".into(),conclusion:Some("success".into()),started_at:Some(dt("2026-12-23T10:00:00Z")),completed_at:Some(dt("2026-12-23T10:00:02Z")),html_url:String::new(),steps:vec![]},
            JobRecord{id:2,name:"b".into(),status:"completed".into(),conclusion:Some("success".into()),started_at:Some(dt("2026-12-23T10:00:00Z")),completed_at:Some(dt("2026-12-23T10:00:04Z")),html_url:String::new(),steps:vec![]},
            JobRecord{id:3,name:"c".into(),status:"completed".into(),conclusion:Some("success".into()),started_at:Some(dt("2026-12-23T10:00:04Z")),completed_at:Some(dt("2026-12-23T10:00:07Z")),html_url:String::new(),steps:vec![]},
        ],workflow_yaml:Some(yaml.into()),workflow_yaml_resolved:true};
        let (cp,complete,unresolved)=graph_critical(&run);
        assert!(complete,"{unresolved:?}");
        assert_eq!(cp,Some(7.0));
    }
    #[test]
    fn negative_interval_is_unknown(){
        assert_eq!(elapsed(Some(dt("2026-12-23T10:00:02Z")),Some(dt("2026-12-23T10:00:01Z"))),None);
    }
    #[test]
    fn markdown_report_ranks_slowest_runs_first() {
        let run = |id, name: &str, wall_seconds| RunAnalysis {
            id, attempt: 1, name: name.into(), conclusion: Some("success".into()),
            wall_seconds: Some(wall_seconds), runner_seconds: Some(wall_seconds),
            critical_path_seconds: None, graph_complete: false,
            jobs: 1, job_summaries: vec![], unresolved_dependencies: vec![], url: format!("https://example.test/runs/{id}"),
        };
        let analysis = Analysis {
            schema_version: 1, snapshot_digest: "snapshot".into(), repository: "dunay2/dvt".into(),
            run_count: 2, complete_run_count: 0, partial_run_count: 2,
            success_count: 2, failure_count: 0, cancelled_count: 0,
            wall_seconds: Stats::default(), runner_seconds: Stats::default(),
            job_seconds: Stats::default(), critical_path_seconds: Stats::default(),
            critical_path_unknown: 2,
            runs: vec![run(1, "fast workflow", 30.0), run(2, "slow workflow", 90.0)],
            warnings: vec![], digest: "analysis".into(),
        };

        let report = render_markdown(&analysis);
        let slow = report.find("slow workflow").expect("slow run is reported");
        let fast = report.find("fast workflow").expect("fast run is reported");
        assert!(report.contains("## Slowest runs"));
        assert!(slow < fast, "slowest run must appear before faster runs");
        assert!(report.contains("90.00 s"));
    }

    #[test]
    fn generate_ci_report_command_returns_slowest_runs_first() {
        let run = |id, name: &str, wall_seconds| RunAnalysis {
            id, attempt: 1, name: name.into(), conclusion: Some("success".into()),
            wall_seconds: Some(wall_seconds), runner_seconds: Some(wall_seconds),
            critical_path_seconds: None, graph_complete: false,
            jobs: 1, job_summaries: vec![], unresolved_dependencies: vec![], url: format!("https://example.test/runs/{id}"),
        };
        let analysis = Analysis {
            schema_version: 1, snapshot_digest: "snapshot".into(), repository: "dunay2/dvt".into(),
            run_count: 2, complete_run_count: 0, partial_run_count: 2,
            success_count: 2, failure_count: 0, cancelled_count: 0,
            wall_seconds: Stats::default(), runner_seconds: Stats::default(),
            job_seconds: Stats::default(), critical_path_seconds: Stats::default(),
            critical_path_unknown: 2,
            runs: vec![run(1, "fast workflow", 30.0), run(2, "slow workflow", 90.0)],
            warnings: vec![], digest: "analysis".into(),
        };

        let report = GenerateCiReport::new(&analysis, Format::Markdown).execute();
        let slow = report.find("slow workflow").expect("slow run is reported");
        let fast = report.find("fast workflow").expect("fast run is reported");
        assert!(report.contains("## Slowest runs"));
        assert!(slow < fast, "slowest run must appear before faster runs");
        assert!(report.contains("90.00 s"));
    }

    #[test]
    fn generate_ci_report_lists_slowest_jobs() {
        let run = RunAnalysis {
            id: 7, attempt: 1, name: "test workflow".into(), conclusion: Some("success".into()),
            wall_seconds: Some(100.0), runner_seconds: Some(100.0), critical_path_seconds: None,
            graph_complete: false, jobs: 2,
            job_summaries: vec![
                JobSummary { id: 11, name: "unit-tests".into(), duration_seconds: Some(20.0), conclusion: Some("success".into()), url: "https://example.test/jobs/11".into() },
                JobSummary { id: 12, name: "browser-tests".into(), duration_seconds: Some(80.0), conclusion: Some("success".into()), url: "https://example.test/jobs/12".into() },
            ],
            unresolved_dependencies: vec![], url: "https://example.test/runs/7".into(),
        };
        let analysis = Analysis {
            schema_version: 1, snapshot_digest: "snapshot".into(), repository: "dunay2/dvt".into(),
            run_count: 1, complete_run_count: 0, partial_run_count: 1, success_count: 1,
            failure_count: 0, cancelled_count: 0, wall_seconds: Stats::default(),
            runner_seconds: Stats::default(), job_seconds: Stats::default(),
            critical_path_seconds: Stats::default(), critical_path_unknown: 1,
            runs: vec![run], warnings: vec![], digest: "analysis".into(),
        };
        let report = GenerateCiReport::new(&analysis, Format::Markdown).execute();
        let slow = report.find("browser-tests").expect("slow job is listed");
        let fast = report.find("unit-tests").expect("fast job is listed");
        assert!(report.contains("## Slowest jobs"));
        assert!(slow < fast);
        assert!(report.contains("80.00 s"));
    }


    #[test]
    fn generate_ci_report_uses_real_markdown_line_breaks() {
        let analysis = Analysis {
            schema_version: 1, snapshot_digest: "snapshot".into(), repository: "dunay2/dvt".into(),
            run_count: 0, complete_run_count: 0, partial_run_count: 0,
            success_count: 0, failure_count: 0, cancelled_count: 0,
            wall_seconds: Stats::default(), runner_seconds: Stats::default(),
            job_seconds: Stats::default(), critical_path_seconds: Stats::default(),
            critical_path_unknown: 0, runs: vec![], warnings: vec![], digest: "analysis".into(),
        };
        let report = GenerateCiReport::new(&analysis, Format::Markdown).execute();
        assert!(report.contains("\n## Slowest runs"), "Markdown headings must start on real lines");
        assert!(!report.contains("\\n"), "report must not contain escaped newline text");
    }


    #[test]
    fn generate_ci_report_mermaid_uses_real_lines_and_declares_graph() {
        let analysis = Analysis {
            schema_version: 1, snapshot_digest: "snapshot".into(), repository: "dunay2/dvt".into(),
            run_count: 0, complete_run_count: 0, partial_run_count: 0,
            success_count: 0, failure_count: 0, cancelled_count: 0,
            wall_seconds: Stats::default(), runner_seconds: Stats::default(),
            job_seconds: Stats::default(), critical_path_seconds: Stats::default(),
            critical_path_unknown: 0, runs: vec![], warnings: vec![], digest: "analysis".into(),
        };
        let report = GenerateCiReport::new(&analysis, Format::Mermaid).execute();
        assert!(report.starts_with("flowchart TD\n"));
        assert!(!report.contains("\\n"), "Mermaid must contain actual line breaks");
    }



    // US-CI1.3/4; C03/C04, Q06/Q08; MATH-01/04/05/06/09.
    fn graph_fixture(yaml: &str, names: &[&str]) -> RunRecord {
        RunRecord {
            id: 99, attempt: 1, name: "fixture".into(), workflow_path: None,
            sha: "abc".into(), event: "push".into(), status: "completed".into(),
            conclusion: Some("success".into()), html_url: String::new(),
            created_at: None, started_at: None, completed_at: None, updated_at: None,
            jobs_complete: true, workflow_yaml: Some(yaml.into()), workflow_yaml_resolved: true,
            jobs: names.iter().enumerate().map(|(i, name)| JobRecord {
                id: i as u64 + 1, name: (*name).into(), status: "completed".into(),
                conclusion: Some("success".into()), started_at: Some(dt("2026-12-23T10:00:00Z")),
                completed_at: Some(dt("2026-12-23T10:00:02Z")), html_url: String::new(), steps: vec![],
            }).collect(),
        }
    }

    #[test]
    fn q06_cycle_has_no_critical_path() {
        let r = graph_fixture("jobs:\n  a: {needs: b}\n  b: {needs: a}\n", &["a","b"]);
        let (cp, complete, _) = graph_critical(&r);
        assert_eq!(cp, None); assert!(!complete);
    }

    #[test]
    fn q06_unresolved_dependency_has_no_critical_path() {
        let r = graph_fixture("jobs:\n  a: {needs: missing}\n", &["a"]);
        let (cp, complete, _) = graph_critical(&r);
        assert_eq!(cp, None); assert!(!complete);
    }

    #[test]
    fn q06_missing_duration_has_no_critical_path() {
        let mut r = graph_fixture("jobs:\n  a: {}\n", &["a"]);
        r.jobs[0].completed_at = None;
        let (cp, complete, _) = graph_critical(&r);
        assert_eq!(cp, None); assert!(!complete);
    }

    #[test]
    fn q06_extra_executed_job_makes_graph_incomplete() {
        let r = graph_fixture("jobs:\n  a: {}\n  b: {needs: a}\n", &["a","b","extra"]);
        let (cp, complete, _) = graph_critical(&r);
        assert_eq!(cp, None); assert!(!complete);
    }

    #[test]
    fn q06_duplicate_display_name_is_ambiguous() {
        let r = graph_fixture("jobs:\n  a: {}\n  b: {needs: a}\n", &["a","a","b"]);
        let (cp, complete, _) = graph_critical(&r);
        assert_eq!(cp, None); assert!(!complete);
    }

    #[test]
    fn q08_empty_sample_is_unknown() {
        let s = stats(&[]);
        assert_eq!(s.n, 0); assert_eq!(s.mean, None); assert_eq!(s.p95, None);
    }

    #[test]
    fn q08_single_observation_has_zero_variance() {
        let s = stats(&[4.0]);
        assert_eq!(s.n, 1); assert_eq!(s.p50, Some(4.0));
        assert_eq!(s.p95, Some(4.0)); assert_eq!(s.variance_population, Some(0.0));
    }

    #[test]
    fn q04_zero_duration_is_valid() {
        let t = dt("2026-12-23T10:00:00Z");
        assert_eq!(elapsed(Some(t), Some(t)), Some(0.0));
    }


    // US-CI1.4/5: C04/C05; MATH-09/10. Existing application entry points.
    #[test]
    fn c04_parallel_jobs_sum_runner_time_not_wall_time() {
        let mut r = graph_fixture("jobs:\n  a: {}\n  b: {}\n", &["a","b"]);
        r.started_at = r.jobs[0].started_at;
        r.completed_at = r.jobs[0].completed_at;
        let snapshot = Snapshot {
            schema_version: 1, repository: "fixture/repo".into(),
            collected_at: dt("2026-12-23T11:00:00Z"),
            window_start: dt("2026-12-23T00:00:00Z"),
            window_end: dt("2026-12-24T00:00:00Z"),
            complete: true, warnings: vec![], runs: vec![r], digest: "fixture".into(),
        };
        let path = std::env::temp_dir().join(format!("metaraven-parallel-{}.json", std::process::id()));
        analyze(snapshot, path.clone()).unwrap();
        let a: Analysis = read_json(&path).unwrap();
        fs::remove_file(path).unwrap();
        assert_eq!(a.runs[0].wall_seconds, Some(2.0));
        assert_eq!(a.runs[0].runner_seconds, Some(4.0));
        assert_eq!(a.runs[0].critical_path_seconds, Some(2.0));
    }

    #[test]
    fn c05_same_analysis_produces_same_report_without_mutation() {
        let a = Analysis {
            schema_version: 1, snapshot_digest: "snapshot".into(), repository: "fixture/repo".into(),
            run_count: 0, complete_run_count: 0, partial_run_count: 0,
            success_count: 0, failure_count: 0, cancelled_count: 0,
            wall_seconds: Stats::default(), runner_seconds: Stats::default(),
            job_seconds: Stats::default(), critical_path_seconds: Stats::default(),
            critical_path_unknown: 0, runs: vec![], warnings: vec![], digest: "analysis".into(),
        };
        let before = serde_json::to_vec(&a).unwrap();
        let first = GenerateCiReport::new(&a, Format::Markdown).execute();
        let second = GenerateCiReport::new(&a, Format::Markdown).execute();
        assert_eq!(first, second);
        assert_eq!(before, serde_json::to_vec(&a).unwrap());
    }

    // US-CI1.6; C06: incompatible repository must be rejected before writing.
    #[test]
    fn c06_different_repositories_are_not_comparable() {
        let a = Analysis {
            schema_version: 1, snapshot_digest: "snapshot".into(), repository: "fixture/base".into(),
            run_count: 0, complete_run_count: 0, partial_run_count: 0,
            success_count: 0, failure_count: 0, cancelled_count: 0,
            wall_seconds: Stats::default(), runner_seconds: Stats::default(),
            job_seconds: Stats::default(), critical_path_seconds: Stats::default(),
            critical_path_unknown: 0, runs: vec![], warnings: vec![], digest: "analysis".into(),
        };
        let mut b = a.clone();
        b.repository = "fixture/head".into();
        let path = std::env::temp_dir().join(format!("metaraven-incompatible-{}.md", std::process::id()));
        assert!(compare(a, b, path.clone()).is_err());
        assert!(!path.exists());
    }

    // B1/B2: map GitHub API records to the product snapshot facts.
    #[test]
    fn b1_run_record_preserves_remote_identity_revision_and_timestamps() {
        let raw = serde_json::json!({
            "id": 8123, "run_attempt": 2, "name": "CI / build",
            "path": ".github/workflows/ci.yml@refs/heads/main",
            "head_sha": "0123456789abcdef", "event": "pull_request",
            "status": "completed", "conclusion": "success",
            "html_url": "https://github.com/dunay2/dvt/actions/runs/8123",
            "created_at": "2026-12-23T10:00:00Z",
            "run_started_at": "2026-12-23T10:00:05Z",
            "completed_at": "2026-12-23T10:02:05Z",
            "updated_at": "2026-12-23T10:02:06Z"
        });
        let run = parse_run_record(&raw).expect("valid run record");
        assert_eq!(run.id, 8123);
        assert_eq!(run.attempt, 2);
        assert_eq!(run.sha, "0123456789abcdef");
        assert_eq!(run.event, "pull_request");
        assert_eq!(run.status, "completed");
        assert_eq!(run.completed_at, Some(dt("2026-12-23T10:02:05Z")));
        assert_eq!(run.updated_at, Some(dt("2026-12-23T10:02:06Z")));
        assert_eq!(run.workflow_path.as_deref(), Some(".github/workflows/ci.yml"));
    }

    #[test]
    fn b1_run_without_completion_keeps_completion_unknown() {
        let raw = serde_json::json!({
            "id": 8124, "name": "CI", "head_sha": "abc", "event": "push",
            "status": "in_progress", "created_at": "2026-12-23T10:00:00Z",
            "run_started_at": "2026-12-23T10:00:05Z",
            "updated_at": "2026-12-23T10:01:00Z"
        });
        let run = parse_run_record(&raw).expect("run without completion is valid");
        assert_eq!(run.completed_at, None);
        assert_eq!(run.updated_at, Some(dt("2026-12-23T10:01:00Z")));
    }

    #[test]
    fn b1_run_without_remote_id_is_rejected() {
        let raw = serde_json::json!({"name":"CI","head_sha":"abc","event":"push"});
        assert!(parse_run_record(&raw).is_err());
    }

    #[test]
    fn b2_job_record_preserves_job_and_step_identity_and_timing() {
        let raw = serde_json::json!({
            "id": 991, "name": "unit-tests", "status": "completed",
            "conclusion": "success",
            "started_at": "2026-12-23T10:00:10Z",
            "completed_at": "2026-12-23T10:01:10Z",
            "html_url": "https://github.com/dunay2/dvt/actions/runs/8123/jobs/991",
            "steps": [{
                "name": "Run tests", "status": "completed", "conclusion": "success",
                "number": 3, "started_at": "2026-12-23T10:00:20Z",
                "completed_at": "2026-12-23T10:00:50Z"
            }]
        });
        let job = parse_job_record(&raw).expect("valid job record");
        assert_eq!(job.id, 991);
        assert_eq!(job.name, "unit-tests");
        assert_eq!(job.started_at, Some(dt("2026-12-23T10:00:10Z")));
        assert_eq!(job.steps.len(), 1);
        assert_eq!(job.steps[0].name, "Run tests");
        assert_eq!(job.steps[0].started_at, Some(dt("2026-12-23T10:00:20Z")));
        assert_eq!(job.steps[0].completed_at, Some(dt("2026-12-23T10:00:50Z")));
    }

    #[test]
    fn b2_missing_job_or_step_timestamps_remain_unknown() {
        let raw = serde_json::json!({
            "id": 992, "name": "pending", "status": "in_progress",
            "html_url": "https://example.test/jobs/992",
            "steps": [{"name":"checkout","status":"in_progress"}]
        });
        let job = parse_job_record(&raw).expect("partial job record is valid");
        assert_eq!(job.started_at, None);
        assert_eq!(job.completed_at, None);
        assert_eq!(job.steps[0].started_at, None);
        assert_eq!(job.steps[0].completed_at, None);
    }

    #[test]
    fn b2_job_without_remote_id_is_rejected() {
        let raw = serde_json::json!({"name":"missing-id","status":"completed","steps":[]});
        assert!(parse_job_record(&raw).is_err());
    }


}
