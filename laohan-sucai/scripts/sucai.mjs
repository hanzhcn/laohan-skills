#!/usr/bin/env node
import {copyFileSync, createWriteStream, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync} from 'node:fs';
import {dirname, extname, join, relative, resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash, randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import dns from 'node:dns';
import https from 'node:https';
import net from 'node:net';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) {
  for (const rawLine of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const divider = line.indexOf('=');
    if (divider < 1) continue;
    const key = line.slice(0, divider).trim();
    const value = line.slice(divider + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) process.env[key] = value;
  }
}

const args = process.argv.slice(2);
const command = args.shift();
const option = (name, fallback = null) => {
  const index = args.indexOf(name);
  return index === -1 ? fallback : args[index + 1];
};
const options = (name) => {
  const out = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === name && args[i + 1] && !args[i + 1].startsWith('--')) out.push(args[i + 1]);
  }
  return out;
};
const required = (name) => {
  const value = option(name);
  if (!value || value.startsWith('--')) throw new Error('缺少参数 ' + name);
  return value;
};
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
/* 清单与配套文档一律先写同目录临时文件再 rename，读者不会读到半截 JSON。 */
const writeAtomic = (file, content) => {
  const temp = file + '.tmp-' + process.pid + '-' + randomBytes(4).toString('hex');
  try {
    writeFileSync(temp, content);
    renameSync(temp, file);
  } finally {
    if (existsSync(temp)) unlinkSync(temp);
  }
};
const writeJson = (file, value) => writeAtomic(file, JSON.stringify(value, null, 2) + '\n');
const now = () => new Date().toISOString();
const safeName = (value) => String(value).replace(/[^a-zA-Z0-9_-]+/g, '_');
const mkdir = (path) => mkdirSync(path, {recursive: true});
const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const firstLine = (error) => String(error?.message || error).split('\n')[0].slice(0, 300);
/* 本地 catalog 的视频类媒体类型集合（同时兼容自录 video 与图库导入的 stock_video）。 */
const VIDEO_MEDIA_TYPES = new Set(['video', 'stock_video']);

const providers = {
  pexels: {
    env: 'PEXELS_API_KEY',
    licenseUrl: 'https://www.pexels.com/license/',
    attribution: 'Photos and videos provided by Pexels; credit the creator when possible.',
  },
  pixabay: {
    env: 'PIXABAY_API_KEY',
    licenseUrl: 'https://pixabay.com/service/license-summary/',
    attribution: 'Videos provided by Pixabay; show source when API results are displayed.',
  },
  coverr: {
    env: 'COVERR_API_KEY',
    licenseUrl: 'https://coverr.co/license/',
    attribution: 'Videos provided by Coverr; API attribution is required.',
  },
  local: {
    env: 'LAOHAN_LOCAL_BROLL_DIR',
    licenseUrl: null,
    attribution: 'Local library asset; retain the original licensing record.',
  },
};

/* 远程只走已核的 provider 主机，出处见 references/providers.md。
 * API 主机是本脚本拼出的固定地址；媒体地址来自 provider 响应，每次（含重定向的每一跳）都按同一张表复核。
 * 没有上游依据的主机不默认放行：具名失败，改用本地素材或 `download --file` 手动文件。 */
const REMOTE_HOSTS = {
  pexels: {api: ['api.pexels.com'], media: ['videos.pexels.com', 'player.vimeo.com']},
  pixabay: {api: ['pixabay.com'], media: ['cdn.pixabay.com']},
  coverr: {api: ['api.coverr.co'], media: ['storage.coverr.co']},
};
const REMOTE_IDLE_MS = 30000;
const REMOTE_TOTAL_MS = 600000;
const REMOTE_MAX_BYTES = 8 * 1024 ** 3;
const API_MAX_BYTES = 32 * 1024 ** 2;
const MAX_REDIRECTS = 5;

const isPublicIp = (address) => {
  if (net.isIPv4(address)) {
    const [a, b] = address.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && b >= 18 && b <= 19) || a >= 224);
  }
  if (net.isIPv6(address)) {
    const value = address.toLowerCase();
    const mapped = value.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPublicIp(mapped[1]);
    return value !== '::' && value !== '::1' && !/^::ffff:/.test(value) && !/^(fc|fd|fe[89ab])/.test(value) && !/^2001:(db8|0:)/.test(value);
  }
  return false;
};

/* 纯解析校验：不合规在这里就失败，解析与连接都不会发生。报错只带主机名，不带路径、查询或凭据。 */
const assertRemoteUrl = (rawUrl, provider, kind) => {
  let url;
  try { url = new URL(String(rawUrl)); } catch { throw new Error('远程地址不是合法 URL'); }
  const allowed = REMOTE_HOSTS[provider]?.[kind] || [];
  if (!allowed.length) throw new Error(provider + ' 没有已核的远程' + (kind === 'api' ? ' API' : '媒体') + '来源，改用本地素材或 --file 手动文件');
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:') throw new Error('远程来源只允许 https，已拒绝：' + host);
  if (url.username || url.password || (url.port && url.port !== '443')) throw new Error('远程地址带用户信息或非默认端口，已拒绝：' + host);
  if (!allowed.includes(host)) throw new Error('远程主机不在已核白名单，未发出请求：' + host);
  return url;
};

const resolvePublic = async (host) => {
  const addresses = await new Promise((done, fail) => dns.lookup(host, {all: true}, (error, list) => (
    error ? fail(new Error('远程主机解析失败：' + host)) : done((list || []).map((entry) => entry.address))
  )));
  if (!addresses.length || !addresses.every(isPublicIp)) throw new Error('远程主机解析到非公开地址，未发出请求：' + host);
  return addresses;
};

/* 发起一次已校验的请求：连接使用刚校验过的地址（自定义 lookup），TLS 保持默认主机名校验，不继承任何代理。 */
const openGuarded = async (rawUrl, provider, kind, headers = {}) => {
  let url = assertRemoteUrl(rawUrl, provider, kind);
  for (let hop = 0; ; hop += 1) {
    if (hop >= MAX_REDIRECTS) throw new Error('远程来源重定向次数过多');
    const addresses = await resolvePublic(url.hostname);
    const response = await new Promise((done, fail) => {
      let index = 0;
      const pinned = (hostname, options, callback) => {
        if (options?.all) return callback(null, addresses.map((address) => ({address, family: net.isIP(address)})));
        const address = addresses[index++ % addresses.length];
        callback(null, address, net.isIP(address));
      };
      const request = https.request(url, {method: 'GET', headers, agent: false, lookup: pinned}, done);
      request.setTimeout(REMOTE_IDLE_MS, () => request.destroy(new Error('远程来源无响应，已超时中止')));
      request.on('error', fail);
      request.end();
    });
    if ([301, 302, 303, 307, 308].includes(response.statusCode)) {
      const location = response.headers.location;
      response.destroy();
      if (!location) throw new Error('远程来源重定向但缺少目标地址');
      url = assertRemoteUrl(new URL(location, url).href, provider, kind);
      continue;
    }
    return response;
  }
};

const rateLimitHeaders = (response) => Object.fromEntries(
  ['x-ratelimit-limit', 'x-ratelimit-remaining', 'x-ratelimit-reset', 'ratelimit-limit', 'ratelimit-remaining', 'ratelimit-reset', 'retry-after']
    .map((name) => [name, response.headers[name]])
    .filter(([, value]) => value !== undefined && value !== null),
);

const fetchJson = async (provider, url, headers = {}) => {
  const response = await openGuarded(url, provider, 'api', headers);
  if (response.statusCode < 200 || response.statusCode >= 300) {
    response.destroy();
    throw new Error('HTTP ' + response.statusCode);
  }
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of response) {
      size += chunk.length;
      if (size > API_MAX_BYTES) throw new Error('API 响应超过大小上限');
      chunks.push(chunk);
    }
  } finally {
    response.destroy();
  }
  return {data: JSON.parse(Buffer.concat(chunks).toString('utf8')), rate_limit: rateLimitHeaders(response)};
};

const bestPexelsFile = (files = [], orientation = 'landscape') => {
  const mp4 = files.filter((file) => file.file_type === 'video/mp4' && file.link);
  const dim = (file) => (orientation === 'portrait' ? (file.height || 0) : (file.width || 0));
  return mp4.sort((a, b) => Math.abs(dim(a) - 1920) - Math.abs(dim(b) - 1920))[0];
};

const searchPexels = async (query, perPage, orientation = 'landscape') => {
  const key = process.env.PEXELS_API_KEY;
  if (!key) throw new Error('缺 PEXELS_API_KEY');
  const orientParam = orientation === 'all' ? '' : '&orientation=' + encodeURIComponent(orientation);
  const url = 'https://api.pexels.com/v1/videos/search?query=' + encodeURIComponent(query) + '&per_page=' + perPage + orientParam;
  const {data, rate_limit} = await fetchJson('pexels', url, {Authorization: key});
  return {rate_limit, candidates: (data.videos || []).map((video) => {
    const file = bestPexelsFile(video.video_files, orientation);
    if (!file) return null;
    return {
      provider: 'pexels',
      asset_id: String(video.id),
      page_url: video.url,
      download_url: file.link,
      preview_url: video.image,
      creator: video.user?.name || null,
      creator_url: video.user?.url || null,
      width: file.width || null,
      height: file.height || null,
      duration_s: video.duration || null,
      tags: [],
    };
  }).filter(Boolean)};
};

const searchPixabay = async (query, perPage) => {
  const key = process.env.PIXABAY_API_KEY;
  if (!key) throw new Error('缺 PIXABAY_API_KEY');
  const url = 'https://pixabay.com/api/videos/?key=' + encodeURIComponent(key) + '&q=' + encodeURIComponent(query) + '&per_page=' + Math.max(3, perPage) + '&safesearch=true&video_type=film';
  const {data, rate_limit} = await fetchJson('pixabay', url);
  return {rate_limit, candidates: (data.hits || []).map((video) => {
    const file = video.videos?.large?.url ? video.videos.large : video.videos?.medium;
    if (!file?.url) return null;
    return {
      provider: 'pixabay',
      asset_id: String(video.id),
      page_url: video.pageURL,
      download_url: file.url,
      preview_url: video.thumbnail || null,
      creator: video.user || null,
      creator_url: video.user && video.user_id ? 'https://pixabay.com/users/' + video.user + '-' + video.user_id + '/' : null,
      width: file.width || null,
      height: file.height || null,
      duration_s: video.duration || null,
      tags: String(video.tags || '').split(',').map((tag) => tag.trim()).filter(Boolean),
    };
  }).filter(Boolean).slice(0, perPage)};
};

const searchCoverr = async (query, perPage) => {
  const key = process.env.COVERR_API_KEY;
  if (!key) throw new Error('缺 COVERR_API_KEY');
  const url = 'https://api.coverr.co/videos?query=' + encodeURIComponent(query) + '&page_size=' + perPage + '&urls=true';
  const {data, rate_limit} = await fetchJson('coverr', url, {Authorization: 'Bearer ' + key});
  return {rate_limit, candidates: (data.hits || []).map((video) => {
    const download = video.urls?.mp4_download || video.urls?.mp4;
    if (!download) return null;
    return {
      provider: 'coverr',
      asset_id: String(video.id),
      page_url: 'https://coverr.co/videos/' + video.id,
      download_url: download,
      preview_url: video.thumbnail || video.poster || null,
      creator: null,
      creator_url: null,
      width: video.max_width || null,
      height: video.max_height || null,
      duration_s: video.duration || null,
      tags: video.tags || [],
    };
  }).filter(Boolean)};
};

const localVideoExtensions = new Set(['.mp4', '.mov', '.mkv', '.m4v', '.webm']);

const materialTokens = (query) => {
  const base = query.toLowerCase().split(/[^a-z0-9一-鿿]+/i).filter((term) => term.length > 1);
  const tokens = new Set(base);
  for (const value of base) if (/^[一-鿿]{4,}$/.test(value)) for (let index = 0; index < value.length - 1; index += 1) tokens.add(value.slice(index, index + 2));
  return [...tokens];
};

const walkLocalVideos = (root, files = []) => {
  if (files.length >= 2000) return files;
  for (const entry of readdirSync(root, {withFileTypes: true})) {
    const file = join(root, entry.name);
    if (entry.isDirectory()) walkLocalVideos(file, files);
    else if (entry.isFile() && localVideoExtensions.has(extname(entry.name).toLowerCase())) files.push(file);
    if (files.length >= 2000) return files;
  }
  return files;
};

const searchLocal = async (query, perPage, library) => {
  if (!library) throw new Error('缺 --local-library 或 LAOHAN_LOCAL_BROLL_DIR');
  const root = resolve(library);
  if (!existsSync(root)) throw new Error('本地素材库不存在: ' + root);
  const catalogPath = join(root, 'catalog.json');
  const terms = materialTokens(query);
  if (existsSync(catalogPath)) {
    const catalog = readJson(catalogPath);
    if (catalog.schema_version !== 1 || !Array.isArray(catalog.assets)) throw new Error('本地素材catalog格式非法');
    const candidates = catalog.assets.filter((asset) => asset.status === 'VERIFIED' && asset.reusable === true && VIDEO_MEDIA_TYPES.has(asset.media_type)).map((asset) => {
      const searchable = [asset.title, asset.summary, asset.search_text, ...(asset.keywords || [])].join(' ').toLowerCase();
      const exact = searchable.includes(query.toLowerCase()) ? 12 : 0;
      const score = exact + terms.reduce((total, term) => total + (searchable.includes(term) ? (term.length >= 4 ? 4 : 2) : 0), 0);
      return {asset, score};
    }).filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score || a.asset.asset_id.localeCompare(b.asset.asset_id)).slice(0, perPage).map(({asset}) => ({
      provider: 'local',
      asset_id: asset.asset_id,
      catalog_asset_id: asset.asset_id,
      page_url: asset.source_url || null,
      download_url: null,
      local_source_path: join(root, asset.local_path),
      preview_url: asset.preview_path ? join(root, asset.preview_path) : null,
      creator: asset.source_kind || 'local-library',
      creator_url: null,
      width: asset.width || null,
      height: asset.height || null,
      duration_s: asset.duration_s || null,
      tags: asset.keywords || [],
      fact_boundary: asset.fact_boundary || 'ILLUSTRATIVE_NOT_PROOF',
    }));
    return {rate_limit: {}, candidates};
  }
  const candidates = walkLocalVideos(root).map((file) => {
    const searchable = relative(root, file).toLowerCase();
    const score = terms.reduce((total, term) => total + (searchable.includes(term) ? 1 : 0), 0);
    return {file, score};
  }).filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score || a.file.localeCompare(b.file)).slice(0, perPage).map(({file}) => ({
    provider: 'local',
    asset_id: createHash('sha1').update(file).digest('hex').slice(0, 16),
    page_url: null,
    download_url: null,
    local_source_path: file,
    preview_url: null,
    creator: 'local-library',
    creator_url: null,
    width: null,
    height: null,
    duration_s: null,
    tags: relative(root, file).split(/[/.\\]/).filter(Boolean),
  }));
  return {rate_limit: {}, candidates};
};

const run = (command, commandArgs) => {
  const result = spawnSync(command, commandArgs, {encoding: 'utf8'});
  if (result.error) throw new Error(command + ' 无法运行：' + (result.error.code || result.error.name));
  if (result.status !== 0) throw new Error(command + ' 失败：' + (result.stderr || result.stdout || result.signal || '').trim());
  return result.stdout;
};

const loadMaterial = (manifest) => {
  if (!Array.isArray(manifest.items)) throw new Error('素材清单缺 items');
  return manifest;
};

const validateSourceManifest = (manifest) => {
  if (!Array.isArray(manifest.broll_requests)) throw new Error('source manifest 缺 broll_requests');
  for (const request of manifest.broll_requests) {
    if (request.source_mode !== 'BROLL_STOCK') throw new Error('非 BROLL_STOCK 请求: ' + request.beat_id);
    if (!request.beat_id || !request.visual_need) throw new Error('请求缺 beat_id 或 visual_need');
  }
};

const providerSearch = async (provider, terms, perProvider, localLibrary, orientation = 'landscape') => {
  const started = Date.now();
  try {
    const candidates = [];
    const rate_limits = [];
    for (const term of terms.slice(0, 3)) {
      let result;
      if (provider === 'pexels') result = await searchPexels(term, perProvider, orientation);
      else if (provider === 'pixabay') result = await searchPixabay(term, perProvider);
      else if (provider === 'coverr') result = await searchCoverr(term, perProvider);
      else if (provider === 'local') result = await searchLocal(term, perProvider, localLibrary);
      else throw new Error('不支持 provider: ' + provider);
      candidates.push(...result.candidates);
      if (Object.keys(result.rate_limit).length) rate_limits.push(result.rate_limit);
    }
    const unique = candidates.filter((candidate, index) => candidates.findIndex((entry) => entry.provider === candidate.provider && entry.asset_id === candidate.asset_id) === index);
    return {
      provider,
      status: unique.length ? 'ok' : 'no_result',
      candidate_count: unique.length,
      elapsed_ms: Date.now() - started,
      rate_limits,
      candidates: unique,
    };
  } catch (error) {
    return {
      provider,
      status: /(^|\s)429\b/.test(error.message) ? 'rate_limited' : 'error',
      candidate_count: 0,
      elapsed_ms: Date.now() - started,
      rate_limits: [],
      error: firstLine(error),
      candidates: [],
    };
  }
};

/* 媒体流式写入同卷临时文件；超时、超量、中断都直接中止。错误只保留状态与原因，不回显响应正文或带签名的地址。 */
const streamRemoteToFile = async (candidate, destination) => {
  const response = await openGuarded(candidate.download_url, candidate.provider, 'media');
  if (response.statusCode !== 200) {
    response.destroy();
    throw new Error('HTTP ' + response.statusCode);
  }
  const output = createWriteStream(destination, {flags: 'wx'});
  const timer = setTimeout(() => response.destroy(new Error('远程下载超过时间上限，已中止')), REMOTE_TOTAL_MS);
  let bytes = 0;
  try {
    await new Promise((done, fail) => {
      response.on('data', (chunk) => {
        bytes += chunk.length;
        if (bytes > REMOTE_MAX_BYTES) return response.destroy(new Error('远程文件超过大小上限，已中止'));
        if (!output.write(chunk)) response.pause();
      });
      output.on('drain', () => response.resume());
      response.on('aborted', () => fail(new Error('远程下载中断')));
      response.on('error', fail);
      output.on('error', fail);
      output.on('finish', done);
      response.on('end', () => output.end());
    });
  } finally {
    clearTimeout(timer);
    if (!response.complete) response.destroy();
    output.destroy();
  }
};

/* 清单锁只包住「读清单 → 改 → 原子写」；取回、探测、抽帧都在锁外。
 * 持有者进程已退出即视为残留锁并自动清理，不会成为永久卡点。
 * 拆锁权由 .break 文件互斥，避免两个等待者同时拆同一把锁。 */
const configuredLockWait = Number(process.env.SUCAI_LOCK_WAIT_MS);
const LOCK_WAIT_MS = Number.isFinite(configuredLockWait) && configuredLockWait > 0 ? configuredLockWait : 15000;
const BREAK_STALE_MS = 10000;
const processAlive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
};
const breakStale = (lock, breakLock) => {
  try {
    writeFileSync(breakLock, JSON.stringify({pid: process.pid}) + '\n', {flag: 'wx'});
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    try {
      if (Date.now() - statSync(breakLock).mtimeMs > BREAK_STALE_MS) unlinkSync(breakLock);
    } catch (ignored) { /* 已被其他等待者清理 */
    }
    return;
  }
  try {
    const holder = Number(JSON.parse(readFileSync(lock, 'utf8')).pid);
    if (!Number.isInteger(holder) || !processAlive(holder)) unlinkSync(lock);
  } catch (ignored) { /* 锁刚被别人替换或移除，回到等待 */
  } finally {
    try { unlinkSync(breakLock); } catch (ignored) { /* 已清理 */
    }
  }
};
const withManifestLock = async (materialFile, critical) => {
  const lock = materialFile + '.lock';
  const breakLock = lock + '.break';
  const started = Date.now();
  for (;;) {
    try {
      writeFileSync(lock, JSON.stringify({pid: process.pid, at: now()}) + '\n', {flag: 'wx'});
      break;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      let holder = null;
      try { holder = Number(JSON.parse(readFileSync(lock, 'utf8')).pid); } catch (ignored) { /* 读不到视为残留 */
      }
      if (holder === null || !processAlive(holder)) breakStale(lock, breakLock);
      if (Date.now() - started >= LOCK_WAIT_MS) {
        throw new Error('素材清单正被其他进程写入，等待超时：' + lock + '（确认没有进程在写后可删除该文件再重试）');
      }
      await new Promise((pause) => setTimeout(pause, 25 + Math.floor(Math.random() * 50)));
    }
  }
  try {
    return await critical();
  } finally {
    try { unlinkSync(lock); } catch (ignored) { /* 已被当作残留清理 */
    }
  }
};

const createSearchManifest = async () => {
  const sourceFile = option('--source');
  const directQueries = options('--query');
  if (!sourceFile && !directQueries.length) throw new Error('请提供 --source <manifest.json> 或至少一个 --query <关键词>');
  if (sourceFile && directQueries.length) throw new Error('--source 与 --query 不能同时使用');
  const out = required('--out');
  const orientation = option('--orientation', 'landscape');
  if (!['landscape', 'portrait', 'all'].includes(orientation)) throw new Error('--orientation 只能是 landscape、portrait 或 all');
  const materialFile = join(out, '素材清单.json');
  const previous = existsSync(materialFile) ? readFileSync(materialFile) : null;
  if (previous && loadMaterial(JSON.parse(previous)).items.some((item) =>
    item.selected_candidate_id || item.candidates?.some((candidate) => candidate.verified_at || candidate.visual_verdict === 'pass'))) {
    throw new Error('素材清单已有视觉复核结果。继续使用这份清单，或用独立 --out 重新搜索。');
  }
  const perProvider = Number(option('--per-provider', '4'));
  if (!Number.isInteger(perProvider) || perProvider < 1 || perProvider > 50) throw new Error('--per-provider 必须是 1-50 的整数');
  const projectLibrary = join(process.cwd(), '本地素材库');
  const localLibrary = option('--local-library', process.env.LAOHAN_LOCAL_BROLL_DIR || (existsSync(projectLibrary) ? projectLibrary : null));
  const selectedProviders = option('--providers', 'pexels,pixabay,coverr').split(',').map((name) => name.trim()).filter(Boolean);
  if (localLibrary && !selectedProviders.includes('local')) selectedProviders.unshift('local');
  const source = sourceFile
    ? readJson(sourceFile)
    : {
      broll_requests: [{
        beat_id: option('--beat', 'B01'),
        source_mode: 'BROLL_STOCK',
        visual_need: directQueries.join(' / '),
        must_not_imply: [],
        query_terms: directQueries,
      }],
    };
  validateSourceManifest(source);
  const root = join(out, 'broll-assets');
  mkdir(join(root, 'files'));
  mkdir(join(root, 'thumbs'));
  const manifest = {
    version: 2,
    generated_at: now(),
    source_manifest: sourceFile || null,
    source_manifest_sha256: sourceFile ? sha256(sourceFile) : null,
    orientation,
    providers_requested: selectedProviders,
    search_policy: 'local_catalog_top_k_plus_network_diversity',
    network_search_weight: 'HIGH',
    download_policy: 'selected_only',
    reuse_policy: 'promote_accepted_only',
    local_library: localLibrary || null,
    items: [],
  };
  for (const request of source.broll_requests) {
    const terms = Array.isArray(request.query_terms) && request.query_terms.length ? request.query_terms : [request.visual_need];
    const candidates = [];
    const provider_health = await Promise.all(selectedProviders.map((provider) => providerSearch(provider, terms, perProvider, localLibrary, orientation)));
    const provider_errors = provider_health.filter((run) => run.error).map(({provider, status, error}) => ({provider, status, error}));
    for (const run of provider_health) {
      for (const result of run.candidates) {
        const candidate_id = result.provider + ':' + result.asset_id;
        if (candidates.some((candidate) => candidate.candidate_id === candidate_id)) continue;
        candidates.push({
          candidate_id,
          ...result,
          license_url: providers[result.provider].licenseUrl,
          attribution: providers[result.provider].attribution,
          query_terms: terms,
          accessed_at: now(),
          download_status: 'not_downloaded',
          visual_verdict: 'unreviewed',
        });
      }
    }
    manifest.items.push({
      beat_id: request.beat_id,
      script_quote: request.script_quote,
      visual_need: request.visual_need,
      must_not_imply: request.must_not_imply || [],
      query_terms: terms,
      status: candidates.length ? 'candidate_unverified' : 'no_result',
      selected_candidate_id: null,
      candidates,
      local_candidate_count: candidates.filter((candidate) => candidate.provider === 'local').length,
      network_candidate_count: candidates.filter((candidate) => candidate.provider !== 'local').length,
      provider_health: provider_health.map(({candidates: _candidates, ...health}) => health),
      provider_errors,
    });
  }
  await withManifestLock(materialFile, () => {
    const current = existsSync(materialFile) ? readFileSync(materialFile) : null;
    if (current ? !previous || !current.equals(previous) : previous) {
      throw new Error('搜索期间素材清单已更新。保留现有结果，请核对清单后重试。');
    }
    writeJson(materialFile, manifest);
    writeAtomic(join(out, '素材清单.md'), renderMarkdown(manifest));
    writeAtomic(join(out, '_credits.md'), renderCredits(manifest));
  });
  console.log('已写入 ' + join(out, '素材清单.json'));
};

const renderMarkdown = (manifest) => {
  const rows = ['# 素材清单', '', '| Beat | 状态 | 候选 | 已选 |', '|---|---|---:|---|'];
  for (const item of manifest.items) rows.push('| ' + item.beat_id + ' | ' + item.status + ' | ' + item.candidates.length + ' | ' + (item.selected_candidate_id || '-') + ' |');
  return rows.join('\n') + '\n';
};

const renderCredits = (manifest) => {
  const lines = ['# 素材署名与来源', ''];
  for (const item of manifest.items) {
    const selected = item.candidates.find((candidate) => candidate.candidate_id === item.selected_candidate_id);
    if (!selected) continue;
    lines.push('- ' + item.beat_id + ': ' + selected.provider + ' · ' + (selected.creator || 'creator unavailable') + ' · ' + selected.page_url);
    lines.push('  - ' + selected.attribution);
  }
  return lines.join('\n') + '\n';
};

/* 正式路径只收「首次出现」的内容：同名文件已存在时必须 SHA 相同，否则拒绝原地替换。
 * 返回 true 表示本次新建，false 表示沿用原文件。 */
const publishFile = (staged, destination, digest) => {
  try {
    linkSync(staged, destination);
    return true;
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    if (sha256(destination) !== digest) throw new Error('同名文件已存在且内容不同，拒绝原地替换：' + destination);
    return false;
  }
};

const STAGING_PREFIX = '.sucai-staging-';

const download = async () => {
  const materialFile = required('--manifest');
  const beat = required('--beat');
  const candidateId = required('--candidate');
  const manualFile = option('--file');
  const manifestDir = dirname(materialFile);
  const out = option('--out', manifestDir);
  if (manualFile && !existsSync(resolve(manualFile))) throw new Error('--file 文件不存在');
  const initialCandidate = loadMaterial(readJson(materialFile)).items.find((entry) => entry.beat_id === beat)
    ?.candidates.find((entry) => entry.candidate_id === candidateId);
  if (!initialCandidate) throw new Error('找不到 candidate: ' + candidateId);
  const filesDir = join(out, 'broll-assets', 'files');
  const thumbsDir = join(out, 'broll-assets', 'thumbs');
  const base = safeName(beat + '_' + initialCandidate.provider + '_' + initialCandidate.asset_id);
  const detectExt = () => {
    const hint = manualFile
      || (initialCandidate.provider === 'local' ? initialCandidate.local_source_path : null)
      || (initialCandidate.download_url ? (() => { try { return new URL(initialCandidate.download_url).pathname; } catch { return ''; } })() : '');
    const ext = hint ? extname(hint).toLowerCase() : '';
    return localVideoExtensions.has(ext) ? ext : '.mp4';
  };
  const fileExt = detectExt();
  const target = join(filesDir, base + fileExt);
  const thumbnail = join(thumbsDir, base + '.jpg');
  /* 同卷 staging：取回、探测、抽帧全部成功后才进入正式路径；失败时正式目录不留文件。 */
  const staging = join(out, 'broll-assets', STAGING_PREFIX + process.pid + '-' + Date.now().toString(36));
  const stagedFile = join(staging, base + fileExt);
  const stagedThumb = join(staging, base + '.jpg');
  let outcome;
  try {
    mkdirSync(staging, {recursive: true});
    if (manualFile) copyFileSync(resolve(manualFile), stagedFile);
    else if (initialCandidate.provider === 'local') {
      if (!initialCandidate.local_source_path || !existsSync(initialCandidate.local_source_path)) throw new Error('本地源文件不存在');
      copyFileSync(initialCandidate.local_source_path, stagedFile);
    } else if (initialCandidate.download_url) {
      await streamRemoteToFile(initialCandidate, stagedFile);
    } else {
      throw new Error('候选没有来源地址');
    }
    const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=width,height,codec_type:stream_disposition=attached_pic', '-of', 'json', stagedFile]));
    const video = probe.streams?.find((stream) => stream.codec_type === 'video' && stream.disposition?.attached_pic !== 1);
    if (!video) throw new Error('源文件没有视频画面，不能作为 B-roll');
    const duration = Number(probe.format?.duration || initialCandidate.duration_s || 1);
    run('ffmpeg', ['-y', '-v', 'error', '-ss', String(Math.max(0, duration / 3)), '-i', stagedFile, '-frames:v', '1', '-vf', 'scale=960:-2', stagedThumb]);
    outcome = {
      sha256: sha256(stagedFile),
      width: video.width || initialCandidate.width,
      height: video.height || initialCandidate.height,
      duration_s: duration,
    };
  } catch (error) {
    outcome = {failure: firstLine(error)};
  }
  let note = '';
  try {
    await withManifestLock(materialFile, () => {
      const manifest = loadMaterial(readJson(materialFile));
      const item = manifest.items.find((entry) => entry.beat_id === beat);
      const candidate = item?.candidates.find((entry) => entry.candidate_id === candidateId);
      if (!candidate) throw new Error('素材清单已变化，找不到 candidate: ' + candidateId);
      if (safeName(beat + '_' + candidate.provider + '_' + candidate.asset_id) !== base) throw new Error('素材清单已变化，候选命名不一致：' + candidateId);
      const first = !candidate.sha256;
      if (!outcome.failure && candidate.sha256 && candidate.sha256 !== outcome.sha256) outcome = {failure: '候选已登记其他内容的摘要，拒绝替换：' + candidateId};
      let createdFile = false;
      let createdThumb = false;
      const rollBackPublish = () => {
        if (createdThumb) unlinkSync(thumbnail);
        if (createdFile) unlinkSync(target);
      };
      if (!outcome.failure) {
        try {
          mkdirSync(filesDir, {recursive: true});
          createdFile = publishFile(stagedFile, target, outcome.sha256);
          mkdirSync(thumbsDir, {recursive: true});
          if (createdFile || !existsSync(thumbnail)) {
            createdThumb = publishFile(stagedThumb, thumbnail, sha256(stagedThumb));
          } else if (candidate.thumb_sha256 && sha256(thumbnail) !== candidate.thumb_sha256) {
            throw new Error('已有缩略图与本次候选记录不符，拒绝重用');
          }
        } catch (error) {
          rollBackPublish();
          createdFile = false;
          createdThumb = false;
          outcome = {failure: firstLine(error)};
        }
      }
      if (outcome.failure) {
        /* 失败只留失败证据：不改 visual_verdict、verified_at 和选中结果；已发布文件完好时清单原样保留。 */
        const recorded = candidate.local_path ? resolve(manifestDir, candidate.local_path) : null;
        const intact = Boolean(recorded && candidate.sha256 && existsSync(recorded) && sha256(recorded) === candidate.sha256);
        if (!intact) {
          if (!candidate.sha256) candidate.download_status = 'download_failed';
          candidate.download_error = outcome.failure;
          candidate.download_failed_at = now();
        }
        if (recorded && !existsSync(recorded)) note = '；已登记文件缺失：' + candidate.local_path;
      } else {
        candidate.local_path = relative(manifestDir, target);
        candidate.thumb_path = relative(manifestDir, thumbnail);
        candidate.sha256 = outcome.sha256;
        candidate.thumb_sha256 = sha256(thumbnail);
        candidate.width = outcome.width;
        candidate.height = outcome.height;
        candidate.duration_s = outcome.duration_s;
        delete candidate.download_error;
        delete candidate.download_failed_at;
        if (first) {
          /* 首次发布的是新内容：记录里已有的任何结论都不能继承；相同 SHA 重跑则原样保留人审与选中。 */
          candidate.download_status = 'downloaded_unverified';
          candidate.visual_verdict = 'unreviewed';
          delete candidate.verified_at;
          delete candidate.visual_reason;
          if (item.selected_candidate_id === candidateId) item.selected_candidate_id = null;
          item.status = item.selected_candidate_id ? 'visually_verified' : 'candidate_unverified';
        }
      }
      try {
        writeJson(materialFile, manifest);
      } catch (error) {
        rollBackPublish();
        throw error;
      }
      writeAtomic(join(manifestDir, '素材清单.md'), renderMarkdown(manifest));
    });
  } finally {
    rmSync(staging, {recursive: true, force: true});
  }
  if (outcome.failure) {
    console.error('下载失败：' + outcome.failure + note);
    process.exitCode = 1;
    return;
  }
  console.log('已下载 ' + target + '；先查看 ' + thumbnail + '，再执行 verify。');
};

const verify = (materialFile) => {
  const beat = required('--beat');
  const candidateId = required('--candidate');
  const verdict = required('--verdict');
  const reason = required('--reason');
  if (!['pass', 'reject'].includes(verdict)) throw new Error('--verdict 只能是 pass 或 reject');
  const manifest = loadMaterial(readJson(materialFile));
  const item = manifest.items.find((entry) => entry.beat_id === beat);
  const candidate = item?.candidates.find((entry) => entry.candidate_id === candidateId);
  if (!candidate || !candidate.local_path || !candidate.thumb_path) throw new Error('候选尚未下载并抽帧');
  const base = dirname(materialFile);
  if (!existsSync(resolve(base, candidate.local_path)) || !existsSync(resolve(base, candidate.thumb_path))) {
    throw new Error('候选文件或缩略图不存在，不能确认视觉复核');
  }
  const videoDigest = sha256(resolve(base, candidate.local_path));
  const thumbnailDigest = sha256(resolve(base, candidate.thumb_path));
  if ((candidate.sha256 && candidate.sha256 !== videoDigest)
      || (candidate.thumb_sha256 && candidate.thumb_sha256 !== thumbnailDigest)) {
    throw new Error('候选视频或缩略图与下载记录不一致，请核原文件或换候选。');
  }
  candidate.sha256 = videoDigest;
  candidate.thumb_sha256 = thumbnailDigest;
  candidate.visual_verdict = verdict;
  candidate.visual_reason = reason;
  candidate.verified_at = now();
  if (verdict === 'pass') {
    item.selected_candidate_id = candidateId;
    item.status = 'visually_verified';
  } else {
    if (item.selected_candidate_id === candidateId) item.selected_candidate_id = null;
    if (item.selected_candidate_id) item.status = 'visually_verified';
    else item.status = item.candidates.some((entry) => entry.visual_verdict === 'unreviewed')
      ? 'candidate_unverified'
      : 'no_approved_candidate';
  }
  writeJson(materialFile, manifest);
  writeAtomic(join(base, '素材清单.md'), renderMarkdown(manifest));
  writeAtomic(join(base, '_credits.md'), renderCredits(manifest));
  console.log('已记录 ' + beat + ' -> ' + verdict);
};

const report = () => {
  const manifest = loadMaterial(readJson(required('--manifest')));
  console.log(renderMarkdown(manifest));
};

try {
  if (command === 'search') await createSearchManifest();
  else if (command === 'download') await download();
  else if (command === 'verify') {
    const materialFile = required('--manifest');
    await withManifestLock(materialFile, () => verify(materialFile));
  } else if (command === 'report') report();
  else throw new Error('用法: sucai.mjs <search|download|verify|report> ...');
} catch (error) {
  console.error('FAIL ' + error.message);
  process.exit(1);
}
