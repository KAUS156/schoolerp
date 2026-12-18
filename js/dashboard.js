
function dashboardStats(){
  const d=HPS.data;
  const demand=d.demands.reduce((a,x)=>a+Number(x.amount||0),0);
  const paid=d.payments.reduce((a,x)=>a+Number(x.amount||0),0);
  document.querySelector("#statStudents").textContent=d.students.length;
  document.querySelector("#statTeachers").textContent=d.teachers.length;
  document.querySelector("#statDemand").textContent=HPS.money(demand);
  document.querySelector("#statDue").textContent=HPS.money(Math.max(0,demand-paid));
}
