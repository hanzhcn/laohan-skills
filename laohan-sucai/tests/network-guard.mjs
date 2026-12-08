/* 测试护栏：经 `node --import 本文件 sucai.mjs ...` 装进真实脚本进程。
 * 默认拦截一切真实连接、真实解析与真实 https 请求，并逐条记录到 SUCAI_TEST_NETLOG。
 * SUCAI_TEST_SIM=1 时，https.request 由 SUCAI_TEST_SCENARIO 描述的合成应答器接管，DNS 也只返回场景给定的地址；
 * socket 连接在任何模式下都被拦截，因此测试不可能触达任何网络。 */
import {createRequire} from 'node:module';
import {appendFileSync, readFileSync} from 'node:fs';
import {EventEmitter} from 'node:events';
import {Readable} from 'node:stream';

const require = createRequire(import.meta.url);
const net = require('node:net');
const dns = require('node:dns');
const https = require('node:https');
const logFile = process.env.SUCAI_TEST_NETLOG;
const record = (entry) => {
  if (logFile) appendFileSync(logFile, JSON.stringify(entry) + '\n');
};
const simulate = process.env.SUCAI_TEST_SIM === '1';
const scenario = simulate ? JSON.parse(readFileSync(process.env.SUCAI_TEST_SCENARIO, 'utf8')) : null;

net.Socket.prototype.connect = function guardedConnect() {
  record({call: 'socket.connect'});
  throw new Error('TEST_GUARD: 禁止真实网络连接');
};

const guardedLookup = (hostname, options, callback) => {
  const done = typeof options === 'function' ? options : callback;
  const host = String(hostname);
  const known = simulate && Array.isArray(scenario.dns) && scenario.dns.includes(host);
  record({call: 'dns.lookup', host, simulated: Boolean(known)});
  const list = known ? scenario.dnsAddresses || ['93.184.216.34'] : [];
  setImmediate(() => (known
    ? done(null, list.map((address) => ({address, family: 4})))
    : done(Object.assign(new Error('TEST_GUARD: 禁止真实解析'), {code: 'ENOTFOUND'}))));
};
dns.lookup = guardedLookup;
if (dns.promises) dns.promises.lookup = () => Promise.reject(new Error('TEST_GUARD: 禁止真实解析'));

let served = 0;
https.request = (url, options, callback) => {
  const target = new URL(String(url));
  record({
    call: 'https.request',
    host: target.hostname,
    pinned: typeof options?.lookup === 'function',
    ownAgent: options?.agent === false,
    tlsVerified: options?.rejectUnauthorized !== false,
  });
  if (!simulate) throw new Error('TEST_GUARD: 禁止真实网络请求');
  const request = new EventEmitter();
  request.end = request.setTimeout = request.destroy = () => request;
  process.nextTick(() => {
    const step = scenario.steps[served] || scenario.steps[scenario.steps.length - 1];
    served += 1;
    const body = step.bodyFile ? readFileSync(step.bodyFile) : Buffer.alloc(0);
    const response = Readable.from(step.status >= 300 && step.status < 400 ? [] : [body.subarray(0, 700), body.subarray(700)]);
    response.statusCode = step.status;
    response.headers = step.headers || {};
    callback(response);
  });
  return request;
};
https.get = https.request;
