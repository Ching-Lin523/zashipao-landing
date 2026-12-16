const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
function render(status, props = {}, calls = []) {
 const exports = {};
 const jsx = (type, props) => ({ type, ...props });
 const code = ts.transpileModule(fs.readFileSync('components/SessionBookingStatus.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
 vm.runInNewContext(code, { exports, require: name => name === 'react/jsx-runtime' ? { jsx, jsxs: jsx } : name === 'react' ? { useRef: value => ({ current: value }), createContext: () => ({}), useContext: () => status, useState: initial => [typeof initial === "function" ? initial() : initial, () => {}], useEffect: () => {} } : name === 'next/navigation' ? { useRouter: () => ({ push: url => calls.push(url) }) } : name === '@/lib/supabase/browser' ? { browserAuth: () => ({ rpc: async (...args) => { calls.push(args); return { error: null }; } }) } : name === 'next/link' ? { default: 'a' } : {}, encodeURIComponent });
 return exports.SessionBookingAction({ sessionId: 'session', full: false, tasks: '', ...props });
}
test('booked sessions link to the existing booking even when full', () => {
 const r = render({ bookings: { session: 'booking' } }, { full: true });
 assert.equal(r.children[0].children, '已預約');
 assert.equal(r.children[1].href, '/my-sessions#booking');
});
test('loading and failed lookups do not offer a duplicate booking action', () => {
 assert.equal(render({ loading: true }).children, '確認預約中…');
 assert.equal(render({ failed: true }).href, '/my-sessions');
});
test('booking click reserves once before navigating and preserves task selection', async () => {
 const calls = [];
 const button = render({ bookings: {} }, { tasks: '1,2' }, calls).children[0];
 await Promise.all([button.onClick(), button.onClick()]);
 assert.deepEqual(JSON.parse(JSON.stringify(calls[0])), ['book_session', { p_session_id: 'session', p_task_ids: [] }]);
 assert.equal(calls[1], '/sessions/book?session=session&reserved=1&tasks=1%2C2');
 assert.equal(calls.length, 2);
 assert.equal(render({ bookings: {} }, { full: true }).disabled, true);
});
test('ongoing booking reserves before entering the waiting bridge; ended sessions cannot book', async () => {
 const calls=[];
 const button=render({bookings:{}},{startsAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+60000).toISOString()},calls).children[0];
 assert.equal(button.children,'立即加入 →');
 await button.onClick();
 assert.equal(calls[1],'/sessions/waiting/session');
 assert.equal(render({bookings:{}},{endsAt:new Date(Date.now()-1000).toISOString()}).children,'已結束');
});

test('existing ongoing bookings also enter through the waiting bridge, even when full', () => {
 const r = render({ bookings: { session: 'booking' } }, { full: true, startsAt: new Date(Date.now()-60000).toISOString(), endsAt: new Date(Date.now()+60000).toISOString() });
 assert.equal(r.children[1].href, '/sessions/waiting/session');
});
test('homepage signed-out action opens the protected booking page without reserving', () => {
 const calls=[];
 const action=render({bookings:{},signedOut:true},{signedOutHref:'/sessions/book?session=session',upcomingLabel:'預約這場 ↗'},calls);
 assert.equal(action.href,'/sessions/book?session=session');
 assert.equal(action.children,'預約這場 ↗');
 assert.equal(calls.length,0);
 assert.equal(render({bookings:{},signedOut:true},{full:true,signedOutHref:'/sessions/book?session=session'}).disabled,true);
});

test('landing waiting entry is available only within five minutes of start for booked users', () => {
 const status={bookings:{session:'booking'}};
 const endsAt=new Date(Date.now()+3600000).toISOString();
 const near={landing:true,startsAt:new Date(Date.now()+240000).toISOString(),endsAt};
 assert.equal(render(status,near).children[1].children,'進入等候區 ↗');
 assert.equal(render(status,near).children[1].href,'/sessions/waiting/session');
 assert.equal(render(status,{...near,startsAt:new Date(Date.now()+600000).toISOString()}).children[1].href,'/my-sessions#booking');
 assert.equal(render(status,{...near,landing:false}).children[1].children,'查看預約');
});
