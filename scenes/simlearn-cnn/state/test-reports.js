// Only E09 publishes a report. Camera, timeline and panel navigation never select a new source.
export function createTestReports(){
  const reports=new Map();
  let latest=null;
  function publish(report){
    if(report?.event_id!=='E09'||report.state!=='Q08'||report.id!=='eval.test_rows'||
      typeof report.fingerprint!=='string'||report.fingerprint.length===0)return false;
    reports.set(report.fingerprint,report);
    latest=report;
    return true;
  }
  return Object.freeze({
    publish,
    read:(fingerprint)=>fingerprint===undefined?latest:reports.get(fingerprint)??null,
  });
}
