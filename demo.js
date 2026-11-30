const demoRole = location.pathname.endsWith('/admin.html') ? 'khan' : 'entry';
const storageKey = 'khan-pages-demo-v1';
const demoSteps = {
 acs_done:['entry','Pending Submission','ACS Pending'],
 acs_update:['both','ACS Pending','Create VIM'],
 vim_submit:['entry','Create VIM','Pending VIM Approval'],
 vim_approve:['khan','Pending VIM Approval','Payment Pending'],
 pay:['khan','Payment Pending','Paid']
};
function seedMasters(data){
 data.projects??=[{id:'project-demo',company:'Sample Engineering',name:'Workshop Expansion',brandId:'brand-demo'}];
 data.brands??=[{id:'brand-demo',company:'Sample Engineering',name:'Sample Power'}];
 data.engineers??=[{id:'engineer-demo',company:'Sample Engineering',email:'engineer@example.com'}];
 data.orders??=[{id:'po-demo',projectId:'project-demo',engineerId:'engineer-demo',number:'PO-DEMO-101'}];
 data.companies??=[];
 for(const {company} of [...data.brands,...data.projects,...data.engineers,...data.invoices]){
  if(company&&!data.companies.some(name=>sameText(name,company)))data.companies.push(company);
 }
 for(const invoice of data.invoices){
  if(invoice.id==='demo-1'){
   invoice.engineerEmail??='engineer@example.com';
   invoice.brand??=data.brands.find(brand=>brand.id===data.projects.find(project=>project.id==='project-demo')?.brandId)?.name;
  }
 }
 return data;
}
function demoRead(){
 const saved=localStorage.getItem(storageKey);
 if(saved){
  const data=JSON.parse(saved);
  for(const invoice of data.invoices){
   if(invoice.status==='Pending ACS Approval')invoice.status='Create VIM';
  }
  return seedMasters(data);
 }
 const invoice={id:'demo-1',company:'Sample Engineering',project:'Workshop Expansion',po:'PO-DEMO-101',invoice:'INV-DEMO-001',date:'2026-11-30',amount:85000,status:'Pending Submission',version:1,pdf:'./sample-invoice.pdf'};
 return seedMasters({invoices:[invoice],history:[[invoice.id,'khan','create','2026-11-30T09:00:00Z',invoice.status]]});
}
function required(body,key){
 const value=String(body[key]??'').trim();
 if(!value)throw Error('Enter '+key+'.');
 return value;
}
function cents(body,key){
 const value=required(body,key);
 if(!/^\d{1,12}(\.\d{1,2})?$/.test(value)||Number(value)<=0)throw Error('Enter a valid '+key+'.');
 return Math.round(Number(value)*100);
}
function sameText(first,second){
 return first.toLowerCase()===second.toLowerCase();
}
function addMaster(data,body){
 if(demoRole!=='khan')throw Error('Only Khan Admin can add master records.');
 if(body.action==='add_company'){
  const company=required(body,'company');
  if(data.companies.some(name=>sameText(name,company)))throw Error('This company already exists.');
  data.companies.push(company);
  return;
 }
 const id=crypto.randomUUID();
 if(body.action==='add_brand'){
  const company=data.companies.find(name=>sameText(name,required(body,'company')));
  const name=required(body,'brand name');
  if(!company)throw Error('Choose an existing company.');
  if(data.brands.some(row=>sameText(row.company,company)&&sameText(row.name,name)))throw Error('This vendor already exists for the company.');
  data.brands.push({id,company,name});
 }else if(body.action==='add_project'){
  const brand=data.brands.find(row=>row.id===body.brandId);
  const name=required(body,'project name');
  if(!brand||!sameText(brand.company,required(body,'company')))throw Error('Choose a vendor under the selected company.');
  if(data.projects.some(row=>row.brandId===brand.id&&sameText(row.name,name)))throw Error('This project already exists for the vendor.');
  data.projects.push({id,company:brand.company,brandId:brand.id,name});
 }else if(body.action==='add_engineer'){
  const company=required(body,'company'),email=required(body,'engineer email').toLowerCase();
  if(!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.split('@').length!==2)throw Error('Enter a valid engineer email.');
  if(data.engineers.some(row=>sameText(row.company,company)&&row.email===email))throw Error('This engineer already exists for the company.');
  data.engineers.push({id,company,email});
 }else{
  const project=data.projects.find(row=>row.id===body.projectId);
  const engineer=data.engineers.find(row=>row.id===body.engineerId);
  if(!project||!engineer||!sameText(project.company,engineer.company))throw Error('Choose a project and an engineer from the same company.');
  const number=required(body,'PO number');
  if(data.orders.some(row=>row.projectId===project.id&&sameText(row.number,number)))throw Error('This PO already exists for the project.');
  const vendor=String(body['vendor / intermediary']??'').trim();
  if(vendor.length>160)throw Error('Vendor name must be 160 characters or fewer.');
  data.orders.push({id,projectId:project.id,engineerId:engineer.id,number,vendor});
 }
}
function applyDemo(data,body){
 const action=body.action;
 if(['add_company','add_brand','add_project','add_engineer','add_po'].includes(action))return addMaster(data,body);
 let invoice;
 if(action==='create'){
  if(demoRole!=='khan')throw Error('Upload invoices from Khan Admin.');
  const order=data.orders.find(row=>row.id===body.poId);
  const project=data.projects.find(row=>row.id===order?.projectId);
  const engineer=data.engineers.find(row=>row.id===(body.engineerId??order?.engineerId));
  if(!project)throw Error('Choose an existing PO.');
  if(body.projectId&&body.projectId!==project.id||body.company&&!sameText(body.company,project.company))throw Error('Choose a PO for the selected project and company.');
  if(body.brandId&&body.brandId!==(project.brandId||'unassigned'))throw Error('Choose a PO for the selected vendor.');
  if(!engineer||!sameText(engineer.company,project.company))throw Error('Choose an engineer from the selected company.');
  const company=project.company,po=order.number,number=required(body,'invoice');
  if(data.invoices.some(row=>sameText(row.invoice,number)&&(row.poId ? row.poId===order.id : sameText(row.company,company)&&sameText(row.project,project.name)&&sameText(row.po,po))))throw Error('This invoice already exists for this PO.');
  const attachment=required(body,'attachment');
  if(!attachment.startsWith('JVBERi0')||attachment.length>2800000)throw Error('Choose a sample PDF up to 2 MB.');
  invoice={id:crypto.randomUUID(),company,brand:data.brands.find(row=>row.id===project.brandId)?.name||'',vendor:order.vendor||'',po,invoice:number,project:project.name,poId:order.id,engineerId:engineer.id,engineerEmail:engineer.email,date:required(body,'invoice date'),amount:cents(body,'amount')/100,remarks:body.remarks,pdf:'data:application/pdf;base64,'+attachment,status:'Pending Submission',version:1};
  data.invoices.push(invoice);
 }else{
  invoice=data.invoices.find(row=>row.id===body.id);
  if(!invoice||invoice.version!==body.version)throw Error('Invoice changed. Reopen the record.');
  const step=action==='vim_update' && ['Pending VIM Approval','Payment Pending','Partially Paid'].includes(invoice.status)
   ? ['both',invoice.status,invoice.status] : demoSteps[action];
  const partial=action==='pay'&&invoice.status==='Partially Paid';
  if(!step||(step[0]!=='both'&&step[0]!==demoRole)||(!partial&&step[1]!==invoice.status))throw Error('This action is unavailable for the current stage.');
  invoice.status=step[2];
  invoice.version++;
  if(action==='acs_done')invoice.aribaDate=required(body,'Ariba submission date');
  if(action==='acs_update'){
   invoice.acs=required(body,'SS number');
   invoice.acsDate=required(body,'SS date');
  }
  if(action==='vim_submit')invoice.vimSubmittedDate=required(body,'VIM submission date');
  if(action==='vim_update'||(action==='vim_submit'&&(body['VIM number']||body['VIM date']))){
   invoice.vim=required(body,'VIM number');
   invoice.vimDate=required(body,'VIM date');
  }
  if(action==='pay'){
   const paid=Math.round((invoice.paidAmount||0)*100)+cents(body,'payment amount');
   const due=Math.round(invoice.amount*100);
   if(paid>due)throw Error('Payment exceeds the remaining balance.');
   const ref=required(body,'payment reference');
   const refs=invoice.paymentReferences||[];
   if(refs.includes(ref.toLowerCase()))throw Error('Payment reference already recorded.');
   invoice.paymentReferences=[...refs,ref.toLowerCase()];
   invoice.paidAmount=paid/100;
   invoice.paymentDate=required(body,'payment date');
   invoice.paymentRef=ref;
   invoice.status=paid===due?'Paid':'Partially Paid';
  }
 }
 data.history.push([invoice.id,demoRole,action,new Date().toISOString(),invoice.status]);
}
async function demoRequest(body){
 try{
  const snapshot=demoRead();
  if(body){
   applyDemo(snapshot,body);
   localStorage.setItem(storageKey,JSON.stringify(snapshot));
  }
  return {ok:true,json:async()=>({role:demoRole,...snapshot})};
 }catch(error){
  const message=error.name==='QuotaExceededError'?'Demo storage is full. Use a smaller sample PDF.':error.message;
  return {ok:false,json:async()=>({error:message})};
 }
}
