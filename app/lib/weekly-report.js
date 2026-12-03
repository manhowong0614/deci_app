function weeklyView(report){
  const max=Math.max(1,...(report.days||[]).map(day=>day.observed||day.rounds||0))
  const days=(report.days||[]).map(day=>({...day,shortDay:day.day.slice(5),height:Math.round((day.observed||day.rounds||0)/max*100),accuracyLabel:day.accuracy==null?'尚无已判定作答':day.accuracy+'%'}))
  const delta=(report.active_days||0)-(report.prior_active_days||0)
  return {...report,days,weak_words:report.weak_words||[],sources:report.sources||[],advice:report.advice||[],hasWordReview:(report.weak_words||[]).some(item=>item.focus==='生词与错词'),
    accuracyLabel:report.accuracy==null?'—':report.accuracy+'%',
    comparison:delta>0?'比前 7 天多学了 '+delta+' 天':delta<0?'比前 7 天少学了 '+(-delta)+' 天':'与前 7 天的学习天数持平'}
}
module.exports={weeklyView}
