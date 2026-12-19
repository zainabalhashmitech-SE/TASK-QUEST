import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STUDY_MS, BREAK_MS, FOCUS_STORAGE_KEY, beginFocus, createFocusState,
  focusDayKey, focusStatsToday, loadFocusState, nextFocusPhase, normalizeFocusState,
  pauseFocus, reconcileFocusTask, remainingFocusMs, resetFocus, saveFocusState, settleFocus,
} from './focus.js';
const START = new Date(2026, 10, 30, 9, 0, 0).getTime();
const withTask = (f = createFocusState()) => ({...f, selectedTaskId:'test-1'});
const task = {id:'test-1', completed:false};

test('study timer starts 25:00, pauses, resumes without drifting', () => {
  let f=beginFocus(withTask(), START);
  assert.equal(f.endsAt, START + STUDY_MS);
  assert.equal(remainingFocusMs(f,START + 60_000),24*60_000);
  f=pauseFocus(f,START + 60_000);
  assert.equal(f.remainingMs,24*60_000);
  assert.equal(remainingFocusMs(f, START + 999_000),24*60_000);
  f=beginFocus(f,START + 999_000);
  assert.equal(f.endsAt,START + 999_000+24*60_000);
});
test('reset restores full study or break time and unfinished work counts 0', () => {
  let f=pauseFocus(beginFocus(withTask(),START),START+12_000);
  f=resetFocus(f);
  assert.equal(f.remainingMs,STUDY_MS);
  assert.equal(f.status,'idle');
  assert.equal(focusStatsToday(f,START).sessions,0);
});
test('study completion counts exactly one session, then starts and finishes break',()=>{
  let f=beginFocus(withTask(),START);
  let result=settleFocus(f,START+STUDY_MS);
  assert.equal(result.finished,'study');
  assert.equal(result.focus.status,'ready-break');
  assert.deepEqual(focusStatsToday(result.focus, START),{sessions:1, minutes:25});
  result=settleFocus(result.focus,START+STUDY_MS+99999);
  assert.equal(result.finished,null);
  assert.equal(focusStatsToday(result.focus,START).sessions,1);
  f=nextFocusPhase(result.focus,START+STUDY_MS);
  assert.equal(f.mode,'break');
  assert.equal(f.endsAt, START+STUDY_MS+BREAK_MS);
  const br=settleFocus(f,START+STUDY_MS+BREAK_MS);
  assert.equal(br.finished,'break');
  assert.equal(br.focus.status,'ready-study');
  assert.deepEqual(focusStatsToday(br.focus, START),{sessions:1, minutes:25});
  assert.equal(nextFocusPhase(br.focus,START+STUDY_MS+BREAK_MS).mode,'study');
});
test('cannot start study without pending task, removed task pauses safely',()=>{
  assert.equal(beginFocus(createFocusState(),START).status,'idle');
  let f=beginFocus(withTask(),START);
  f=reconcileFocusTask(f,[],START+1000);
  assert.equal(f.selectedTaskId,null);
  assert.equal(f.status,'paused');
  assert.equal(f.remainingMs,STUDY_MS-1000);
  assert.equal(reconcileFocusTask(withTask(),[task]).selectedTaskId,'test-1');
});
test('storage uses its own key without modifying main app data, reload retains active timer',()=>{
  const mem=new Map([['taskquest:v1','existing task and XP data']]);
  const storage={getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)};
  const running=beginFocus(withTask(),START);
  assert.equal(saveFocusState(running,storage),true);
  assert.equal(mem.get('taskquest:v1'),'existing task and XP data');
  const read=loadFocusState(storage);
  assert.equal(read.endsAt, running.endsAt);
  assert.equal(read.status, 'running');
  assert.ok(mem.has(FOCUS_STORAGE_KEY));
});
test('daily focus minutes reset by local calendar date',()=>{
  const completed=settleFocus(beginFocus(withTask(),START),START+STUDY_MS).focus;
  assert.deepEqual(focusStatsToday(completed, START),{sessions:1,minutes:25});
  assert.deepEqual(focusStatsToday(completed, START+24*60*60*1000),{sessions:0,minutes:0});
});
test('stale/malformed saved focus falls back to safe fields',()=>{
  const f=normalizeFocusState({mode:'fake',status:'running',remainingMs:9_999_999,endsAt:null, selectedTaskId:23});
  assert.equal(f.status,'paused');
  assert.equal(f.selectedTaskId,null);
  assert.ok(f.remainingMs <= STUDY_MS);
});
