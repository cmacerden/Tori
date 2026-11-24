import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
const root = '.superpowers/sdd/2026-11-19-tori-p02-built-in-exams';
if (existsSync(root + '/grading-fixture.json')) throw new Error('Existing grading fixture must be cleaned up before replacement');
process.loadEnvFile('apps/web/.env.local');
const project = process.env.TORI_HOSTED_TEST_PROJECT;
if (!project || new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname !== project + '.supabase.co') throw new Error('Explicit matching development project required');
const suffix = randomBytes(6).toString('hex');
const fixture = {
  project,
  classId: randomUUID(),
  quizId: randomUUID(),
  versionId: randomUUID(),
  attempts: [randomUUID(), randomUUID(), randomUUID()],
  password: randomBytes(24).toString('base64url') + 'aA1!',
  actors: Object.fromEntries(['teacher', 'student', 'otherteacher', 'otherstudent'].map(name => [name, { id: randomUUID(), email: `p02-grading-${name}-${suffix}@example.invalid` }])),
};
const sql = ['begin;'];
for (const [name, actor] of Object.entries(fixture.actors)) {
  sql.push(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,email_change,email_change_token_new,recovery_token) values ('00000000-0000-0000-0000-000000000000','${actor.id}','authenticated','authenticated','${actor.email}',extensions.crypt('${fixture.password}',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','');`);
  sql.push(`insert into auth.identities(id,provider_id,user_id,identity_data,provider,created_at,updated_at) values ('${randomUUID()}','${actor.id}','${actor.id}','{"sub":"${actor.id}","email":"${actor.email}"}','email',now(),now());`);
  sql.push(`insert into public.profiles(id,role,display_name) values ('${actor.id}','${name.includes('teacher') ? 'teacher' : 'student'}','Synthetic ${name}');`);
}
sql.push(`insert into public.classes(id,teacher_id,name) values ('${fixture.classId}','${fixture.actors.teacher.id}','Synthetic grading class');`);
sql.push(`insert into public.class_memberships(class_id,student_id) values ('${fixture.classId}','${fixture.actors.student.id}');`);
sql.push(`insert into public.activities(id,class_id,title,state,revision) values ('${fixture.quizId}','${fixture.classId}','Synthetic grading quiz','draft',1);`);
const snapshot = JSON.stringify({
  title: 'Synthetic grading quiz', theme: '#3b5ccc', targetItemCount: 2, actualItemCount: 2,
  durationMinutes: null, attemptLimit: 3,
  sections: [{ id: 's1', heading: 'Basics', items: [
    { question: { id: 'q1', type: 'boolean', prompt: 'Synthetic true statement' }, points: 500 },
    { question: { id: 'q2', type: 'long', prompt: 'Synthetic essay' }, points: 500 },
  ] }],
}).replaceAll("'", "''");
const keys = JSON.stringify({ answerKeys: [
  { questionId: 'q1', key: { type: 'boolean', points: 500, correct: true } },
  { questionId: 'q2', key: { type: 'long', points: 500 } },
]}).replaceAll("'", "''");
sql.push(`insert into public.quiz_versions(id,activity_id,revision,public_snapshot) values ('${fixture.versionId}','${fixture.quizId}',1,'${snapshot}');`);
sql.push(`insert into private.quiz_version_keys(version_id,private_snapshot) values ('${fixture.versionId}','${keys}');`);
sql.push(`update public.activities set published_version_id = '${fixture.versionId}', state = 'published' where id = '${fixture.quizId}';`);
for (const [index, attempt] of fixture.attempts.entries()) {
  sql.push(`insert into public.attempts(id,class_id,activity_id,student_id,version_id,attempt_number,state,started_at,ended_at,deadline_at) values ('${attempt}','${fixture.classId}','${fixture.quizId}','${fixture.actors.student.id}','${fixture.versionId}',${index + 1},'submitted',now(),now(),null);`);
  sql.push(`insert into public.answers(attempt_id,question_id,answer,revision,saved_at) values ('${attempt}','q1','true'::jsonb,1,now()),('${attempt}','q2','"Synthetic essay answer"'::jsonb,1,now());`);
  sql.push(`insert into private.final_answers(attempt_id,answers,finalized_at,source) values ('${attempt}','{"q1":true,"q2":"Synthetic essay answer"}',now(),'submitted');`);
}
sql.push(`update public.activities set first_started_at = now() where id = '${fixture.quizId}';`);
// Attempt 1 is released 7/10; retake 2 needs manual review; retake 3 is lower.
for (const [index, essay] of [[0, 200], [2, 0]]) {
  const attempt = fixture.attempts[index];
  sql.push(`insert into public.question_grades(attempt_id,question_id,status,earned,possible,released) values ('${attempt}','q1','final',500,500,${index === 0}),('${attempt}','q2','final',${essay},500,${index === 0});`);
}
sql.push(`insert into public.grade_releases(activity_id,student_id,attempt_id,released_at,released_by) values ('${fixture.quizId}','${fixture.actors.student.id}','${fixture.attempts[0]}',now(),'${fixture.actors.teacher.id}');`);
sql.push('commit;');
mkdirSync(root, { recursive: true });
writeFileSync(root + '/grading-fixture.json', JSON.stringify(fixture));
writeFileSync(root + '/grading-fixture-seed.sql', sql.join('\n'));
const ids = Object.values(fixture.actors).map(actor => `'${actor.id}'`).join(',');
writeFileSync(root + '/grading-fixture-cleanup.sql', `begin; delete from public.classes where id = '${fixture.classId}' and teacher_id = '${fixture.actors.teacher.id}'; delete from public.profiles where id in (${ids}); delete from auth.users where id in (${ids}) and email like '%${suffix}@example.invalid'; commit; select count(*) as remaining from auth.users where id in (${ids});`);
console.log('Bounded synthetic grading fixture prepared; credentials remain in ignored scratch files.');
