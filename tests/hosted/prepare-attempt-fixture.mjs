import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
const root = '.superpowers/sdd/2026-11-19-tori-p02-built-in-exams';
const files = ['attempt-fixture.json', 'attempt-fixture-seed.sql', 'attempt-fixture-readiness.sql', 'attempt-fixture-cleanup.sql'];
for (const file of files) if (existsSync(root + '/' + file)) throw new Error('Existing attempt fixture must be cleaned up before replacement');
process.loadEnvFile('apps/web/.env.local');
const project = process.env.TORI_HOSTED_TEST_PROJECT;
if (!project || new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname !== project + '.supabase.co') throw new Error('Explicit matching development project required');
const suffix = randomBytes(6).toString('hex');
const teacher = { id: randomUUID(), email: `p02-attempt-teacher-${suffix}@example.invalid` };
const student = { id: randomUUID(), email: `p02-attempt-student-${suffix}@example.invalid` };
const fixture = {
  project,
  classId: randomUUID(),
  activity1: randomUUID(),
  activity2: randomUUID(),
  version2: randomUUID(),
  readiness1: Array.from({ length: 10 }, () => randomUUID()),
  readiness2: randomUUID(),
  password: randomBytes(24).toString('base64url') + 'aA1!',
  teacher,
  student,
};
const snapshot = (title) => JSON.stringify({
  title, theme: '#123456', targetItemCount: 1, actualItemCount: 1, durationMinutes: 20, attemptLimit: 1,
  sections: [{ id: 's1', heading: 'Basics', items: [{ question: { id: 'q1', type: 'boolean', prompt: 'True?' }, points: 100 }] }],
});
const sql = ['begin;'];
for (const [role, actor] of [['teacher', fixture.teacher], ['student', fixture.student]]) {
  sql.push(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,email_change,email_change_token_new,recovery_token) values ('00000000-0000-0000-0000-000000000000','${actor.id}','authenticated','authenticated','${actor.email}',extensions.crypt('${fixture.password}',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','');`);
  sql.push(`insert into auth.identities(id,provider_id,user_id,identity_data,provider,created_at,updated_at) values ('${randomUUID()}','${actor.id}','${actor.id}','{"sub":"${actor.id}","email":"${actor.email}"}','email',now(),now());`);
  sql.push(`insert into public.profiles(id,role,display_name) values ('${actor.id}','${role}','Synthetic attempt ${role}');`);
}
sql.push(`insert into public.classes(id,teacher_id,name) values ('${fixture.classId}','${fixture.teacher.id}','Synthetic attempt concurrency check');`);
sql.push(`insert into public.class_memberships(class_id,student_id) values ('${fixture.classId}','${fixture.student.id}');`);
sql.push(`insert into public.activities(id,class_id,title,state,revision) values ('${fixture.activity1}','${fixture.classId}','Synthetic attempt quiz 1','draft',1),('${fixture.activity2}','${fixture.classId}','Synthetic attempt quiz 2','draft',1);`);
sql.push(`insert into public.quiz_versions(id,activity_id,revision,public_snapshot) values ('${randomUUID()}','${fixture.activity1}',1,'${snapshot('Synthetic attempt quiz 1')}'),('${fixture.version2}','${fixture.activity2}',1,'${snapshot('Synthetic attempt quiz 2')}');`);
sql.push(`update public.activities set published_version_id = (select id from public.quiz_versions where activity_id = '${fixture.activity1}'), state = 'published' where id = '${fixture.activity1}';`);
sql.push(`update public.activities set published_version_id = '${fixture.version2}', state = 'published' where id = '${fixture.activity2}';`);
const readiness = (id, activity) => `('${id}','${fixture.student.id}','${activity}',now(),now(),now()+interval '60 seconds')`;
sql.push(`insert into private.extension_readiness(id,student_id,activity_id,issued_at,last_contact_at,expires_at) values ${[...fixture.readiness1.map(id => readiness(id, fixture.activity1)), readiness(fixture.readiness2, fixture.activity2)].join(',')};`);
sql.push('commit;');
mkdirSync(root, { recursive: true });
writeFileSync(root + '/attempt-fixture.json', JSON.stringify(fixture));
writeFileSync(root + '/attempt-fixture-seed.sql', sql.join('\n'));
const ids = fixture.readiness1.concat(fixture.readiness2).map(id => `'${id}'`).join(',');
writeFileSync(root + '/attempt-fixture-readiness.sql', `begin; update private.extension_readiness set issued_at=now(), last_contact_at=now(), expires_at=now()+interval '60 seconds', consumed_at=null where id in (${ids}); commit;`);
const actorIds = [fixture.teacher.id, fixture.student.id].map(id => `'${id}'`).join(',');
writeFileSync(root + '/attempt-fixture-cleanup.sql', `begin; delete from public.classes where id = '${fixture.classId}' and teacher_id = '${fixture.teacher.id}'; delete from public.profiles where id in (${actorIds}); delete from auth.users where id in (${actorIds}) and email like '%${suffix}@example.invalid'; commit; select count(*) as remaining from auth.users where id in (${actorIds});`);
console.log('Bounded synthetic attempt fixture prepared; credentials remain in ignored scratch files.');
