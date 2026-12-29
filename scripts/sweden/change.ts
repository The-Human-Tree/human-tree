/** Lists what changes for people who were in the tree before: details that were missing, and the number of their family where it joins a larger one. */
import {pool} from '../../server/db.ts'
import {readFileSync,writeFileSync} from 'node:fs'
const d=process.argv[2], moved=readFileSync(d+'/moved.csv','utf8').trim().split('\n').filter(Boolean).map(l=>l.split(',').map(Number)), to=new Map(moved as [number,number][])
const r=(await pool.query('select id,component from person where component=any($1)',[[...to.keys()]])).rows
const rows=new Map(readFileSync(d+'/matched.tsv','utf8').trim().split('\n').map(l=>{const c=l.split('\t');return [Number(c[0]),c]}))
for(const x of r){const c=rows.get(x.id)??[String(x.id),...Array(9).fill('\\N')];c[9]=String(to.get(x.component));rows.set(x.id,c)}
writeFileSync(d+'/change.tsv',[...rows.values()].map(c=>c.join('\t')).join('\n')+'\n');console.log('people in families that join another',r.length,'changes',rows.size);await pool.end()
