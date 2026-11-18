const dialog = document.querySelector('#preview-dialog');
const roleTabs = [...document.querySelectorAll('[data-role]')];
const roleCopy = {
  teacher: {heading:'Your class, without the clutter.', benefits:['Create classes and share enrollment codes.','Set questions, points, timers, and attempts.','Review sessions and release grades when ready.'], greeting:'Good morning, Morgan!', message:'Ready for a great week?', subtitle:'4 sessions are ready to review.', last:'Reports', section:'Your classes', metaOne:'32 students', metaTwo:'28 students', activityTitle:'Recent activity', activityCopy:'Biology quiz · Session complete', activityBadge:'Ready for review'},
  student: {heading:'A clear place to do your best.', benefits:['Join your class with the code from your teacher.','Check exam details and extension readiness.','Find submitted work and released grades.'], greeting:'Hello, Alex!', message:'Your next exam is here.', subtitle:'Biology quiz · 20 questions', last:'Grades', section:'Your classes', metaOne:'Ms. Reyes', metaTwo:'Mr. Santos', activityTitle:'Your next exam', activityCopy:'Biology quiz · General Science', activityBadge:'View exam'}
};
function setRole(role, focus = false) {
  if (!roleCopy[role]) return;
  const copy = roleCopy[role];
  roleTabs.forEach(tab => {const active = tab.dataset.role === role; tab.setAttribute('aria-selected', String(active));tab.tabIndex = active ? 0 : -1;if (focus && active) tab.focus();});
  document.querySelector('#role-panel').setAttribute('aria-labelledby', `${role}-tab`);
  document.querySelector('#role-heading').textContent = copy.heading;
  document.querySelector('#role-benefits').replaceChildren(...copy.benefits.map(benefit => {const li = document.createElement('li');li.textContent = benefit;return li;}));
  const fields = {'mini-greeting':'greeting','mini-message':'message','mini-subtitle':'subtitle','mini-nav-last':'last','mini-section':'section','mini-meta-one':'metaOne','mini-meta-two':'metaTwo','mini-activity-title':'activityTitle','mini-activity-copy':'activityCopy','mini-activity-badge':'activityBadge'};
  Object.entries(fields).forEach(([id, field]) => {document.getElementById(id).textContent = copy[field];});
}
roleTabs.forEach(tab => {
  tab.addEventListener('click', () => setRole(tab.dataset.role));
  tab.addEventListener('keydown', event => {if (['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) {event.preventDefault();const role = event.key === 'Home' ? 'teacher' : event.key === 'End' ? 'student' : tab.dataset.role === 'teacher' ? 'student' : 'teacher';setRole(role, true);}});
});
document.querySelectorAll('[data-open-preview]').forEach(button => button.addEventListener('click', () => {dialog.showModal();document.body.classList.add('dialog-open');}));
document.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => document.body.classList.remove('dialog-open'));
dialog.addEventListener('click', event => {const bounds = dialog.getBoundingClientRect();if (event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) dialog.close();});
document.querySelectorAll('[data-preview-role]').forEach(button => button.addEventListener('click', () => {const role = button.dataset.previewRole;setRole(role);dialog.close();document.querySelector('#classroom').scrollIntoView({behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});setTimeout(() => document.querySelector(`#${role}-tab`).focus({preventScroll:true}), 350);}));
