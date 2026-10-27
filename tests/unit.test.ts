import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choice, csv, HttpError, id, points, prioridades, sla, text } from '../dist/lib/domain.js';
import { hashToken, newToken } from '../dist/lib/auth.js';
import db from '../dist/config/database.js';
test('SLA e pontos preservam as três prioridades do PHP',()=>{
  assert.deepEqual(sla('alta'),[4,24]);assert.deepEqual(sla('media'),[8,48]);assert.deepEqual(sla('baixa'),[16,120]);
  assert.equal(points('alta'),50);assert.equal(points('media'),30);assert.equal(points('baixa'),20);
});
test('validação rejeita IDs, enums e textos inválidos',()=>{
  for(const value of [null,[],{},0,-1,'1 OR 1=1','2.5',Number.MAX_SAFE_INTEGER+1])assert.throws(()=>id(value),HttpError);
  assert.equal(id('12'),12);assert.equal(choice('alta',prioridades,'Prioridade'),'alta');
  assert.throws(()=>choice('urgente',prioridades,'Prioridade'),HttpError);
  assert.throws(()=>text(' ','Assunto'),HttpError);assert.throws(()=>text('abcd','Assunto',3),HttpError);assert.throws(()=>text({},'Assunto'),HttpError);assert.equal(text(' abc ','Assunto'),'abc');
});
test('CSV escapa aspas, quebras de linha e fórmulas de planilha',()=>{
  const result=csv([{assunto:'=1+1',descricao:'Texto "com aspas"\ne quebra',n:4}]);
  assert.match(result,/"'=1\+1"/);assert.match(result,/"Texto ""com aspas""\ne quebra"/);assert.ok(result.startsWith('\ufeff'));
});
test('tokens são imprevisíveis e persistidos somente pelo hash',()=>{
  const a=newToken(),b=newToken();assert.match(a,/^[a-f0-9]{64}$/);assert.notEqual(a,b);assert.notEqual(hashToken(a),a);assert.equal(hashToken(a),hashToken(a));
});
test.after(async()=>{await db.end();});
