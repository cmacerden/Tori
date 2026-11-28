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

const nav = document.querySelector('.desktop-nav');
const pill = nav.querySelector('.nav-pill');
const navLinks = [...nav.querySelectorAll('a')];
function movePill(link) {
  if (!link) { pill.style.opacity = '0'; return; }
  pill.style.width = `${link.offsetWidth}px`;
  pill.style.transform = `translateX(${link.offsetLeft}px)`;
  pill.style.opacity = '1';
}
navLinks.forEach(link => {
  link.addEventListener('pointerenter', () => movePill(link));
  link.addEventListener('focus', () => movePill(link));
});
nav.addEventListener('pointerleave', () => movePill(nav.contains(document.activeElement) ? document.activeElement : null));
nav.addEventListener('focusout', event => { if (!nav.contains(event.relatedTarget)) movePill(nav.querySelector('a:hover')); });
window.addEventListener('resize', () => movePill(nav.querySelector('a:hover, a:focus')));

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
document.querySelectorAll('.motion-words > div').forEach(row => {
  const text = row.textContent.replaceAll(" ✦ ", "\u00a0\u00a0\u00a0✦\u00a0\u00a0\u00a0");
  row.textContent = '';
  for (let i = 0; i < 2; i++) { const span = document.createElement('span'); span.textContent = (text.trim() + "\u00a0\u00a0\u00a0\u00a0").repeat(4); row.append(span); }
});
if (window.gsap && window.ScrollTrigger) {
  gsap.registerPlugin(ScrollTrigger);
  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    document.body.classList.add('motion-enabled');
    const loops = [...document.querySelectorAll('.motion-words > div')].map(row => {
      const spans = row.querySelectorAll('span');
      return gsap.fromTo(spans, {xPercent: -100}, {xPercent: 0, duration: 35, ease: 'none', repeat: -1});
    });
    let speedTween;
    const velocity = ScrollTrigger.create({onUpdate(self) {
      const speed = 1 + Math.min(Math.abs(self.getVelocity()) / 500, 4);
      loops.forEach(loop => { loop.timeScale(speed); });
      speedTween?.kill();
      speedTween = gsap.to(loops, {timeScale: 1, duration: 1.2, overwrite: true});
    }});
    const steps = [...document.querySelectorAll('.step')];
    const dots = [...document.querySelectorAll('.steps-dots a')];
    const label = document.querySelector('.steps-label');
    const update = index => { label.textContent = `${String(index + 1).padStart(2, '0')} · ${steps[index].querySelector('h3').textContent}`; dots.forEach((dot, i) => i === index ? dot.setAttribute('aria-current', 'step') : dot.removeAttribute('aria-current')); };
    update(0);
    const triggers = steps.map((step, index) => ScrollTrigger.create({trigger: step, start: 'top center', end: 'bottom center', onToggle: self => {
      if (!self.isActive) return;
      update(index);
      gsap.fromTo(step.querySelectorAll('.step-number, h3, p'), {opacity: 0, y: 24}, {opacity: 1, y: 0, duration: .6, stagger: .08, ease: 'power2.out', overwrite: true});
      gsap.fromTo(step.querySelector('.step-art'), {opacity: 0, y: 28, scale: .96}, {opacity: 1, y: 0, scale: 1, duration: .75, ease: 'power2.out', overwrite: true});
    }}));
    const snap = ScrollTrigger.create({trigger: '.steps-grid', start: 'top top', end: 'bottom bottom', snap: {snapTo: value => {
      const start = snap.start, range = snap.end - start;
      const positions = steps.map(step => gsap.utils.clamp(0, 1, (step.getBoundingClientRect().top + window.scrollY - start) / range));
      return gsap.utils.snap(positions, value);
    }, duration: {min: .2, max: .5}, delay: .15, ease: 'power1.inOut'}});
    return () => { document.body.classList.remove('motion-enabled'); velocity.kill(); snap.kill(); triggers.forEach(trigger => trigger.kill()); loops.forEach(loop => loop.kill()); speedTween?.kill(); dots.forEach(dot => dot.removeAttribute('aria-current')); };
  });
}

const tiltCard = document.querySelector('.dashboard-illustration');
const tiltMotion = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
function resetTilt() {
  tiltCard.style.removeProperty('--tilt-x');
  tiltCard.style.removeProperty('--tilt-y');
  tiltCard.classList.remove('tilting');
}
tiltCard.addEventListener('pointermove', event => {
  if (!tiltMotion.matches || event.pointerType === 'touch') return;
  const bounds = tiltCard.getBoundingClientRect();
  const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
  const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
  tiltCard.style.setProperty('--tilt-x', `${(0.5 - y) * 24}deg`);
  tiltCard.style.setProperty('--tilt-y', `${(x - 0.5) * 24}deg`);
  tiltCard.style.setProperty('--light-x', `${x * 100}%`);
  tiltCard.style.setProperty('--light-y', `${y * 100}%`);
  tiltCard.classList.add('tilting');
});
tiltCard.addEventListener('pointerleave', resetTilt);
tiltMotion.addEventListener('change', resetTilt);
