import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
const root = '.superpowers/sdd/2026-11-19-tori-p02-built-in-exams';
if (existsSync(root + '/browser-fixture.json')) throw new Error('Existing fixture must be cleaned up before replacement');
process.loadEnvFile('apps/web/.env.local');
const project = process.env.TORI_HOSTED_TEST_PROJECT;
if (!project || new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname !== project + '.supabase.co') throw new Error('Explicit matching development project required');
const suffix = randomBytes(6).toString('hex');
const fixture = { project, classId: randomUUID(), password: randomBytes(24).toString('base64url') + 'aA1!', actors: Object.fromEntries(['teacherA','teacherB','student'].map((name) => [name, {id:randomUUID(), email:`p02-${name.toLowerCase()}-${suffix}@example.invalid`}])) };
const sql = ['begin;'];
for (const [name, actor] of Object.entries(fixture.actors)) {
 sql.push(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,email_change,email_change_token_new,recovery_token) values ('00000000-0000-0000-0000-000000000000','${actor.id}','authenticated','authenticated','${actor.email}',extensions.crypt('${fixture.password}',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','');`);
 sql.push(`insert into auth.identities(id,provider_id,user_id,identity_data,provider,created_at,updated_at) values ('${randomUUID()}','${actor.id}','${actor.id}','{"sub":"${actor.id}","email":"${actor.email}"}','email',now(),now());`);
 sql.push(`insert into public.profiles(id,role,display_name) values ('${actor.id}','${name === 'student' ? 'student' : 'teacher'}','Synthetic ${name}');`);
}
sql.push(`insert into public.classes(id,teacher_id,name) values ('${fixture.classId}','${fixture.actors.teacherA.id}','Synthetic quiz browser check');`);
sql.push(`insert into public.class_memberships(class_id,student_id) values ('${fixture.classId}','${fixture.actors.student.id}');`);
sql.push('commit;');
mkdirSync(root, { recursive:true });
writeFileSync(root + '/browser-fixture.json', JSON.stringify(fixture));
writeFileSync(root + '/browser-fixture-seed.sql',sql.join('\n'));
const ids = Object.values(fixture.actors).map(actor => `'${actor.id}'`).join(',');
writeFileSync(root + '/browser-fixture-cleanup.sql',`begin; delete from public.classes where id = '${fixture.classId}' and teacher_id = '${fixture.actors.teacherA.id}'; delete from public.profiles where id in (${ids}); delete from auth.users where id in (${ids}) and email like '%${suffix}@example.invalid'; commit; select count(*) as remaining from auth.users where id in (${ids});`);
console.log('Bounded synthetic fixture prepared; credentials remain in ignored scratch files.');
