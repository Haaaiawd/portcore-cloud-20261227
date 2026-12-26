const types=new Set('start inspect propose check confirm revise handoff wait resume submit finish'.split(' '))
const keys=new Set('actorRole scene version node evidenceId action model promptVersion latencyMs result reasonCode billId boxId operationId'.split(' '))
const valid=x=>typeof x==='string'&&/^[\p{L}\p{N}_.:/ -]{1,80}$/u.test(x)
export function createRecorder({runId,trialId,caseId,mode}) {
 if(![runId,trialId,caseId].every(valid)||!['walkthrough','paper','A','B','C'].includes(mode)) throw Error('Invalid identifiers')
 const rows=[]
 let t0,waiting=null,finished=false
 return {
  record(kind,fields={}){
   if(finished||!types.has(kind)||(rows.length===0)!==(kind==='start'))throw Error('Invalid event order')
   for(const [k,v] of Object.entries(fields)){
    if(!keys.has(k)||(k==='latencyMs'? !Number.isFinite(v)||v<0:!valid(v)))throw Error('Invalid field: '+k)
   }
   if(waiting&&kind!=='resume')throw Error('Resume first')
   if(kind==='resume'){
    if(!waiting||waiting!==fields.reasonCode)throw Error('Unmatched wait')
    waiting=null
   }
   if(kind==='wait'){
    if(!['external','system','pause'].includes(fields.reasonCode))throw Error('Missing wait reason')
    waiting=fields.reasonCode
   }
   const now=performance.now()
   if(!rows.length)t0=now
   const row={schema:1,runId,trialId,caseId,mode,seq:rows.length+1,kind,at:new Date().toISOString(),elapsedMs:Math.round(now-t0),...fields}
   rows.push(Object.freeze(row));finished=kind==='finish'
   return row
  },
  exportJSONL(){return rows.map(x=>JSON.stringify(x)).join('\n')+(rows.length?'\n':'')}
 }
}
