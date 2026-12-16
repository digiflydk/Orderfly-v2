const {test}=require('node:test'),assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');
const {soldOutUntil,activeSoldOutIds}=loadTs('src/lib/sold-out.ts');
const week=(open,close,closed=[])=>Object.fromEntries(['monday','tuesday','wednesday','thursday','friday','saturday','sunday'].map(day=>[day,{isOpen:!closed.includes(day),open,close}]));
const at=iso=>new Date(iso);
test('a marking lasts until the opening after the current or upcoming period (Copenhagen time)',()=>{
 const hours=week('11:00','21:00');
 // Tuesday 2026-12-15, CET (UTC+1).
 assert.equal(soldOutUntil(hours,at('2026-12-15T13:00:00Z')),Date.parse('2026-12-16T10:00:00Z'),'marked at 14:00 -> Wednesday 11:00');
 assert.equal(soldOutUntil(hours,at('2026-12-15T08:00:00Z')),Date.parse('2026-12-16T10:00:00Z'),'before opening -> the whole day');
 assert.equal(soldOutUntil(hours,at('2026-12-15T21:00:00Z')),Date.parse('2026-12-16T10:00:00Z'),'after closing at 22:00 -> the next opening');
 assert.equal(soldOutUntil(hours,at('2026-12-15T23:30:00Z')),Date.parse('2026-12-16T10:00:00Z'),'00:30 Wed still counts as after Tuesday closing -> Wed 11:00');
 assert.equal(soldOutUntil(hours,at('2026-12-16T03:59:00Z')),Date.parse('2026-12-16T10:00:00Z'),'04:59 Wed is still the night -> Wed 11:00');
 assert.equal(soldOutUntil(hours,at('2026-12-16T04:00:00Z')),Date.parse('2026-12-17T10:00:00Z'),'05:00 Wed is before Wednesday opening -> the whole Wednesday');
 assert.equal(soldOutUntil(hours,at('2026-12-16T08:00:00Z')),Date.parse('2026-12-17T10:00:00Z'),'09:00 Wed -> the whole Wednesday');
});
test('overnight periods, closed days and missing hours',()=>{
 const night=week('17:00','02:00');
 assert.equal(soldOutUntil(night,at('2026-12-16T00:00:00Z')),Date.parse('2026-12-16T16:00:00Z'),'01:00 Wed is still Tuesday -> Wed 17:00');
 assert.equal(soldOutUntil(night,at('2026-12-16T02:00:00Z')),Date.parse('2026-12-16T16:00:00Z'),'03:00 Wed is after Tuesday\'s closing at 02:00 -> Wed 17:00');
 assert.equal(soldOutUntil(night,at('2026-12-16T05:00:00Z')),Date.parse('2026-12-17T16:00:00Z'),'06:00 Wed is before Wednesday opening -> Thu 17:00');
 assert.equal(soldOutUntil(night,at('2026-12-15T22:00:00Z')),Date.parse('2026-12-16T16:00:00Z'),'23:00 Tue inside the overnight period -> Wed 17:00');
 const closed=week('11:00','21:00',['wednesday','thursday']);
 assert.equal(soldOutUntil(closed,at('2026-12-15T13:00:00Z')),Date.parse('2026-12-18T10:00:00Z'),'closed days are skipped');
 const weekly=week('11:00','21:00',['monday','tuesday','wednesday','thursday','saturday','sunday']);
 assert.equal(soldOutUntil(weekly,at('2026-12-15T13:00:00Z')),Date.parse('2026-12-18T10:00:00Z'),'closed today -> the next opening');
 assert.equal(soldOutUntil(weekly,at('2026-12-18T13:00:00Z')),Date.parse('2026-12-25T10:00:00Z'),'one day a week -> the next Friday');
 const midnight=Date.parse('2026-12-15T23:00:00Z');
 for(const hours of [undefined,null,{},week('11:00','21:00',['monday','tuesday','wednesday','thursday','friday','saturday','sunday']),week('bad','21:00')])assert.equal(soldOutUntil(hours,at('2026-12-15T13:00:00Z')),midnight);
});
test('daylight saving transitions keep local opening times',()=>{
 const hours=week('11:00','21:00');
 // Saturday 28 March 2026 CET -> Sunday 29 March CEST (UTC+2).
 assert.equal(soldOutUntil(hours,at('2026-03-28T13:00:00Z')),Date.parse('2026-03-29T09:00:00Z'));
 // Saturday 24 October 2026 CEST -> Sunday 25 October CET (UTC+1).
 assert.equal(soldOutUntil(hours,at('2026-10-24T12:00:00Z')),Date.parse('2026-10-25T10:00:00Z'));
 assert.equal(soldOutUntil(undefined,at('2026-03-28T13:00:00Z')),Date.parse('2026-03-28T23:00:00Z'),'midnight before spring forward');
 assert.equal(soldOutUntil(undefined,at('2026-10-25T12:00:00Z')),Date.parse('2026-10-25T23:00:00Z'),'midnight after fall back');
});
test('active ids ignore expired and malformed entries',()=>{
 const items={a:{until:2000,markedAt:1,markedBy:'x'},b:{until:1000,markedAt:1,markedBy:'x'},c:null,d:{until:'3000'},e:{}};
 assert.deepEqual(activeSoldOutIds(items,1000),['a']);
 for(const value of [undefined,null,'x',42])assert.deepEqual(activeSoldOutIds(value,0),[]);
});
