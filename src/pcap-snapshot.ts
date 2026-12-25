// App 内直接解析 PCAPdroid 的 pcap（LINKTYPE_RAW）：离线读取 TCP 流 → GCP 分帧 →
// 会话密钥 + AES-CBC 解密 → 取 s2c 的应用层 opcode/body → 生成和电脑脚本相同格式的快照。
//
// 聊天/公告等其它流量不会进入游戏端口，只有 8195 端口的 TCP 流会被重组。
// 抓包必须包含 GCP 建连时的 ACK（通常在进入游戏前开始抓就能拿到）。

import { ModeOfOperation } from 'aes-js';
import petCatalog from './data/pet-catalog.json';
import natureOptions from './data/pet-natures.json';
import { shinyEggs } from './shiny-eggs';
import { GLASS_SNAPSHOT_KIND, GLASS_SNAPSHOT_VERSION, type GlassSnapshot } from './glass-snapshot';
import { SHINY_EGG_SNAPSHOT_KIND, SHINY_EGG_SNAPSHOT_VERSION, type ShinyEggSnapshot } from './shiny-egg-snapshot';
import type { GlassCardEntry, GlassCardSelection, GlassRecord } from './glass-store';
import { PRISM_BALL_SEASONS, type LocalHomeSnapshot, type LocalProfile, type LocalPrismBag, type LocalProfilePet } from './local-profile';
import type { PetDetail } from './rocom';

const GAME_PORT = 8195;
const GCP_MAGIC_0 = 0x33;
const GCP_MAGIC_1 = 0x66;
const GCP_FIXED_HEADER = 21;
const GCP_CMD_ACK = 0x1002;
const GCP_CMD_DATA = 0x4013;
const OPCODE_LOGIN_RSP = 0x0102;
const OPCODE_BAG_PAGE_RSP = 0x1344;
const OPCODE_PET_PAGE_RSP = 0x1346;
const OPCODE_HOME_INFO_RSP = 0x8106;
const BAG_TYPE_PET_EGG = 8;
const MAX_GCP_PACKET = 8 * 1024 * 1024;
const MAX_START_PROBE = 16;

/** pcap / pcapng 的常见文件头；UI 用它决定走二进制解析还是 JSON 解析。 */
export function looksLikePcapFile(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && (
    bytes[0] === 0xd4 || bytes[0] === 0x4d || bytes[0] === 0xa1
    || (bytes[0] === 0x0a && bytes[1] === 0x0d && bytes[2] === 0x0d && bytes[3] === 0x0a)
  );
}

export type PcapAccount = { uid: string; name?: string; capturedAt: number };

export type PcapSnapshotResult = {
  account?: PcapAccount;
  profile?: LocalProfile;
  eggs?: ShinyEggSnapshot;
  glass?: GlassSnapshot;
  warnings: string[];
};

type TcpPacket = {
  srcIp: string;
  dstIp: string;
  srcPort: number;
  dstPort: number;
  sequence: number;
  payload: Uint8Array;
};

type Flow = {
  c2s: { sequence: number; payload: Uint8Array }[];
  s2c: { sequence: number; payload: Uint8Array }[];
};

type ProtoField = {
  number: number;
  wire: number;
  value: number;
  /** wire 0 的原始 64 位值；负数 int64 不能直接用 Number 读。 */
  big?: bigint;
  bytes?: Uint8Array;
};

type GcpFrame = { command: number; headerExtra: Uint8Array; body: Uint8Array };
type AppMessage = { opcode: number; body: Uint8Array };
type Account = PcapAccount;

function readU16BE(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] << 8) | bytes[offset + 1]) >>> 0;
}

function readU32BE(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
}

function readU32LE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
}

function textOf(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes).trim();
}

/* -------------------------------------------------------------------------- */
/* pcap → TCP 段                                                              */
/* -------------------------------------------------------------------------- */

type PcapLinkKind = 'raw' | 'ethernet' | 'sll';

function ipv4Text(bytes: Uint8Array, offset: number): string {
  return `${bytes[offset]}.${bytes[offset + 1]}.${bytes[offset + 2]}.${bytes[offset + 3]}`;
}

function ipv6Text(bytes: Uint8Array, offset: number): string {
  const groups: string[] = [];
  for (let i = 0; i < 16; i += 2) groups.push(readU16BE(bytes, offset + i).toString(16));
  return groups.join(':');
}

/** 返回 IP 负载（TCP 段）的起始偏移和 IP 版本；不支持的分片/扩展头直接跳过。 */
function locateTcpSegment(data: Uint8Array, link: PcapLinkKind): { version: 4 | 6; offset: number } | null {
  let offset = 0;
  if (link === 'ethernet') {
    if (data.length < 14) return null;
    let etherType = readU16BE(data, 12);
    offset = 14;
    while (etherType === 0x8100 || etherType === 0x88a8) {
      if (offset + 4 > data.length) return null;
      etherType = readU16BE(data, offset + 2);
      offset += 4;
    }
    if (etherType !== 0x0800) return null;
  } else if (link === 'sll') {
    if (data.length < 16) return null;
    const protocol = readU16BE(data, 14);
    if (protocol !== 0x0800) return null;
    offset = 16;
  } else {
    link = 'raw';
  }
  if (offset >= data.length) return null;
  const version = data[offset] >>> 4;
  if (version !== 4 && version !== 6) return null;
  return { version, offset };
}

function parseTcpPacket(data: Uint8Array, link: PcapLinkKind): TcpPacket | null {
  const located = locateTcpSegment(data, link);
  if (!located) return null;
  const { version, offset } = located;
  let ipHeaderLength: number;
  let totalLength: number;
  let protocol: number;
  let srcIp: string;
  let dstIp: string;

  if (version === 4) {
    if (data.length < offset + 20) return null;
    ipHeaderLength = (data[offset] & 0x0f) * 4;
    totalLength = readU16BE(data, offset + 2);
    if (ipHeaderLength < 20 || offset + ipHeaderLength > data.length || totalLength < ipHeaderLength) return null;
    // 分片（MF 或 fragment offset）不支持，避免把半个包当成完整 TCP 段。
    if ((readU16BE(data, offset + 6) & 0x3fff) !== 0) return null;
    protocol = data[offset + 9];
    srcIp = ipv4Text(data, offset + 12);
    dstIp = ipv4Text(data, offset + 16);
    totalLength = Math.min(totalLength, data.length - offset);
  } else {
    if (data.length < offset + 40) return null;
    ipHeaderLength = 40;
    totalLength = readU16BE(data, offset + 4) + 40;
    protocol = data[offset + 6];
    srcIp = ipv6Text(data, offset + 8);
    dstIp = ipv6Text(data, offset + 24);
    totalLength = Math.min(totalLength, data.length - offset);
  }
  if (protocol !== 6) return null;
  const tcpOffset = offset + ipHeaderLength;
  if (tcpOffset + 20 > offset + totalLength) return null;
  const srcPort = readU16BE(data, tcpOffset);
  const dstPort = readU16BE(data, tcpOffset + 2);
  if (srcPort !== GAME_PORT && dstPort !== GAME_PORT) return null;
  const dataOffset = ((data[tcpOffset + 12] >>> 4) & 0x0f) * 4;
  if (dataOffset < 20 || tcpOffset + dataOffset > offset + totalLength) return null;
  const payload = data.subarray(tcpOffset + dataOffset, offset + totalLength);
  if (!payload.length) return null;
  return { srcIp, dstIp, srcPort, dstPort, sequence: readU32BE(data, tcpOffset + 4), payload };
}

function readPcapTcpPackets(bytes: Uint8Array): { packets: TcpPacket[]; truncated: boolean } {
  if (bytes.length >= 4 && bytes[0] === 0x0a && bytes[1] === 0x0d && bytes[2] === 0x0d && bytes[3] === 0x0a) {
    throw new Error('只支持 PCAP 文件；如果这是 pcapng，请在 PCAPdroid 的转储模式里选择「PCAP 文件」。');
  }
  if (bytes.length < 24) throw new Error('这不是有效的 pcap 文件（文件头不完整）。');
  const magic = bytes[0];
  const little = magic === 0xd4 || magic === 0x4d;
  if (!(little || magic === 0xa1)) throw new Error('只支持 PCAP 文件；如果这是 pcapng，请在 PCAPdroid 的转储模式里选择「PCAP 文件」。');
  const linkCode = little ? readU32LE(bytes, 20) & 0xffff : readU32BE(bytes, 20) & 0xffff;
  const link: PcapLinkKind = linkCode === 1 ? 'ethernet' : linkCode === 113 ? 'sll' : 'raw';
  let offset = 24;
  let truncated = false;
  const packets: TcpPacket[] = [];
  while (offset + 16 <= bytes.length) {
    const included = little ? readU32LE(bytes, offset + 8) : readU32BE(bytes, offset + 8);
    offset += 16;
    if (included > bytes.length - offset) { truncated = true; break; }
    const data = bytes.subarray(offset, offset + included);
    offset += included;
    const packet = parseTcpPacket(data, link);
    if (packet) packets.push(packet);
  }
  return { packets, truncated };
}

/* -------------------------------------------------------------------------- */
/* TCP 重组与 GCP 解密                                                        */
/* -------------------------------------------------------------------------- */

function reassemble(segments: { sequence: number; payload: Uint8Array }[]): { data: Uint8Array; complete: boolean } {
  if (!segments.length) return { data: new Uint8Array(0), complete: true };
  const ordered = [...segments].sort((a, b) => a.sequence - b.sequence);
  const chunks: Uint8Array[] = [];
  let cursor = ordered[0].sequence;
  let complete = true;
  for (const segment of ordered) {
    const end = segment.sequence + segment.payload.length;
    if (end <= cursor) continue;
    if (segment.sequence > cursor) complete = false;
    const startOffset = Math.max(0, cursor - segment.sequence);
    const part = segment.payload.subarray(startOffset);
    chunks.push(part);
    cursor = segment.sequence + segment.payload.length;
  }
  let total = 0;
  for (const chunk of chunks) total += chunk.length;
  const data = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) { data.set(chunk, at); at += chunk.length; }
  return { data, complete };
}

function deframeGcp(buffer: Uint8Array): GcpFrame[] {
  const frames: GcpFrame[] = [];
  let offset = 0;
  while (offset + GCP_FIXED_HEADER <= buffer.length) {
    if (buffer[offset] !== GCP_MAGIC_0 || buffer[offset + 1] !== GCP_MAGIC_1) {
      offset += 1;
      continue;
    }
    const command = readU16BE(buffer, offset + 6);
    const headerLength = readU32BE(buffer, offset + 13);
    const bodyLength = readU32BE(buffer, offset + 17);
    if (headerLength < GCP_FIXED_HEADER || headerLength + bodyLength > MAX_GCP_PACKET) {
      offset += 2;
      continue;
    }
    const total = headerLength + bodyLength;
    if (offset + total > buffer.length) break;
    frames.push({
      command,
      headerExtra: buffer.subarray(offset + GCP_FIXED_HEADER, offset + headerLength),
      body: buffer.subarray(offset + headerLength, offset + total),
    });
    offset += total;
  }
  return frames;
}

function keyFromAck(frame: GcpFrame): Uint8Array | undefined {
  if (frame.command !== GCP_CMD_ACK || frame.headerExtra.length < 18) return undefined;
  return frame.headerExtra.slice(2, 18);
}

/** Go 的 crypto/cipher CBC 不去 PKCS padding；aes-js 同样按原始块解密。 */
function decryptGcpBody(key: Uint8Array, body: Uint8Array): Uint8Array | null {
  let iv: Uint8Array;
  let ciphertext: Uint8Array;
  if (body.length >= 32 && (body.length - 16) % 16 === 0) {
    iv = body.subarray(0, 16);
    ciphertext = body.subarray(16);
  } else if (body.length >= 16 && body.length % 16 === 0) {
    iv = new Uint8Array(16);
    ciphertext = body;
  } else {
    return null;
  }
  try {
    const cipher = new ModeOfOperation.cbc(key, iv);
    return Uint8Array.from(cipher.decrypt(ciphertext));
  } catch {
    return null;
  }
}

function messagesFromFlow(flow: Flow) {
  const s2c = reassemble(flow.s2c);
  const c2s = reassemble(flow.c2s);
  const s2cFrames = deframeGcp(s2c.data);
  const c2sFrames = deframeGcp(c2s.data);
  // 绝大多数 pcap 里 ACK 是 s2c 的第一批帧；c2s 也可能出现 ACK，一并识别。
  let key: Uint8Array | undefined;
  let foundKey = false;
  for (const frame of [...s2cFrames, ...c2sFrames]) {
    const candidate = keyFromAck(frame);
    if (candidate) { key = candidate; foundKey = true; }
  }
  return { messages: serverMessages(s2cFrames, key), streamsComplete: s2c.complete && c2s.complete, foundKey };
}

function* serverMessages(frames: GcpFrame[], currentKey: Uint8Array | undefined): Generator<AppMessage> {
  for (const frame of frames) {
    const candidate = keyFromAck(frame);
    if (candidate) { currentKey = candidate; continue; }
    if (frame.command !== GCP_CMD_DATA || !currentKey) continue;
    const plain = decryptGcpBody(currentKey, frame.body);
    if (!plain) continue;
    // s2c 明文 internal header [4:6] 固定为 0x55aa；密钥不对会得到乱码，不能继续解。
    if (plain.length < 10 || plain[4] !== 0x55 || plain[5] !== 0xaa) continue;
    yield { opcode: readU16BE(plain, 2), body: plain.subarray(10) };
  }
}

/* -------------------------------------------------------------------------- */
/* protobuf wire 解码（只需要读取指定字段，不需要引入整套 proto 运行时）        */
/* -------------------------------------------------------------------------- */

function readVarint(bytes: Uint8Array, offset: number): { value: number; next: number; big: bigint } | null {
  let value = 0;
  let big = 0n;
  let shift = 0;
  let cursor = offset;
  while (cursor < bytes.length && shift <= 63) {
    const byte = bytes[cursor];
    cursor += 1;
    value += (byte & 0x7f) * 2 ** shift;
    big |= BigInt(byte & 0x7f) << BigInt(shift);
    if (byte < 0x80) return { value, next: cursor, big };
    shift += 7;
  }
  return null;
}

function decodeProto(bytes: Uint8Array): ProtoField[] {
  const fields: ProtoField[] = [];
  let cursor = 0;
  while (cursor < bytes.length) {
    const tag = readVarint(bytes, cursor);
    if (!tag || !Number.isFinite(tag.value)) break;
    const fieldNumber = Math.floor(tag.value / 8);
    const wire = tag.value & 7;
    if (!fieldNumber) break;
    cursor = tag.next;
    if (wire === 0) {
      const value = readVarint(bytes, cursor);
      if (!value) break;
      fields.push({ number: fieldNumber, wire, value: value.value, big: value.big });
      cursor = value.next;
    } else if (wire === 1) {
      if (cursor + 8 > bytes.length) break;
      fields.push({ number: fieldNumber, wire, value: 0 });
      cursor += 8;
    } else if (wire === 2) {
      const length = readVarint(bytes, cursor);
      if (!length || !Number.isFinite(length.value) || length.value < 0) break;
      cursor = length.next;
      if (length.value > bytes.length - cursor) break;
      fields.push({ number: fieldNumber, wire, value: 0, bytes: bytes.subarray(cursor, cursor + length.value) });
      cursor += length.value;
    } else if (wire === 5) {
      if (cursor + 4 > bytes.length) break;
      fields.push({ number: fieldNumber, wire, value: 0 });
      cursor += 4;
    } else {
      break;
    }
  }
  return fields;
}

function lastVar(fields: ProtoField[], number: number): number | undefined {
  for (let i = fields.length - 1; i >= 0; i -= 1) {
    if (fields[i].number === number && fields[i].wire === 0) return fields[i].value;
  }
  return undefined;
}

function lastBytes(fields: ProtoField[], number: number): Uint8Array | undefined {
  for (let i = fields.length - 1; i >= 0; i -= 1) {
    if (fields[i].number === number && fields[i].wire === 2) return fields[i].bytes;
  }
  return undefined;
}

function allBytes(fields: ProtoField[], number: number): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (const field of fields) if (field.number === number && field.wire === 2 && field.bytes) out.push(field.bytes);
  return out;
}

function nested(fields: ProtoField[], number: number): ProtoField[] {
  const bytes = lastBytes(fields, number);
  return bytes ? decodeProto(bytes) : [];
}

function countField(fields: ProtoField[], number: number): number | undefined {
  const value = lastVar(fields, number);
  return value !== undefined && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

/** 有符号 int64 字段（比如声音 dB）：proto 用十位 varint 表示二进制补码负数。 */
function signedField(fields: ProtoField[], number: number): number | undefined {
  for (let i = fields.length - 1; i >= 0; i -= 1) {
    const field = fields[i];
    if (field.number !== number || field.wire !== 0 || field.big === undefined) continue;
    const signed = field.big > 0x7fffffffffffffffn ? field.big - 0x10000000000000000n : field.big;
    const value = Number(signed);
    return Number.isSafeInteger(value) ? value : undefined;
  }
  return undefined;
}

/* -------------------------------------------------------------------------- */
/* 登录 / 背包异色蛋 / 宠物炫彩                                               */
/* -------------------------------------------------------------------------- */

function plausiblePlayerName(value: string): boolean {
  return value.length > 0 && value.length <= 40 && !/[\u0000-\u001f\u007f]/.test(value);
}

function accountFromBrief(fields: ProtoField[]): Account | null {
  const uid = lastVar(fields, 1);
  const nameBytes = lastBytes(fields, 3);
  const openIdBytes = lastBytes(fields, 2);
  const loginTime = lastVar(fields, 32);
  if (uid === undefined || uid < 10000 || !Number.isSafeInteger(uid)) return null;
  if (!nameBytes || !openIdBytes) return null;
  if (!loginTime || loginTime < 1500000000 || loginTime > 2500000000) return null;
  const name = textOf(nameBytes);
  const openId = textOf(openIdBytes);
  if (!plausiblePlayerName(name) || !/^\d{5,30}$/.test(openId)) return null;
  return { uid: String(uid), name, capturedAt: loginTime };
}

type Login = { account: Account; brief: ProtoField[]; player: ProtoField[] };

function parseLogin(body: Uint8Array): Login | null {
  // ZoneLoginRsp { player_info: PlayerInfo { brief_info: PlayerBriefInfo, ... } }
  const player = nested(decodeProto(body), 2);
  const brief = nested(player, 1);
  const account = accountFromBrief(brief);
  if (account) return { account, brief, player };
  // 旧版本曾出现头部多出若干字节导致结构对不上；保留 wire 层试探作为兼容兜底。
  const limit = Math.min(MAX_START_PROBE, body.length - 8);
  let best: Login | null = null;
  for (let start = 0; start <= limit; start += 1) {
    const fields = decodeProto(body.subarray(start));
    const account = accountFromBrief(fields);
    if (account && (!best || fields.length > best.brief.length)) best = { account, brief: fields, player: [] };
  }
  return best;
}

function profileFromLogin({ account, brief, player }: Login, warnings: string[]): LocalProfile {
  const summary = nested(brief, 92);
  const card = nested(summary, 3);
  const counts = nested(card, 13);
  const avatar = countField(card, 1);
  const profile: LocalProfile = {
    ...account,
    level: countField(brief, 5),
    worldLevel: countField(brief, 6) ?? countField(card, 12),
    avatarId: avatar ? String(avatar) : undefined,
    handbookCount: countField(card, 6) ?? countField(summary, 7),
    petCount: countField(summary, 5),
    shiningCount: countField(counts, 2),
    glassCount: countField(counts, 3),
  };

  // 图鉴按编号而非形态计数。仅当已收集项与名片数量一致时提供明细。
  const rows = allBytes(nested(nested(player, 4), 8), 2);
  if (rows.length && profile.handbookCount !== undefined) {
    const collected = new Set<number>();
    for (const bytes of rows) {
      const row = decodeProto(bytes);
      const no = countField(row, 1);
      if (no && lastVar(row, 7) === 3) collected.add(no);
    }
    if (collected.size === profile.handbookCount) {
      profile.handbookNos = [...collected].sort((a, b) => a - b);
    } else {
      warnings.push('图鉴明细与角色摘要不一致，仅更新图鉴收集数。');
    }
  }
  return profile;
}

type EggPageItem = { gid: number; itemId: number; updateTime: number; num: number };
type EggPage = { totalPage: number; page: number; items: EggPageItem[] };

function parseEggPage(body: Uint8Array): EggPage | null {
  const root = decodeProto(body);
  const totalPage = lastVar(root, 2);
  const page = lastVar(root, 3);
  const bag = lastBytes(root, 4);
  if (!totalPage || !page || !bag) return null;
  const items: EggPageItem[] = [];
  for (const listBytes of allBytes(decodeProto(bag), 3)) {
    const list = decodeProto(listBytes);
    if (lastVar(list, 1) !== BAG_TYPE_PET_EGG) continue;
    for (const itemBytes of allBytes(list, 2)) {
      const item = decodeProto(itemBytes);
      const gid = lastVar(item, 1);
      const itemId = lastVar(item, 2);
      const updateTime = lastVar(item, 4);
      if (gid === undefined || itemId === undefined || !updateTime) continue;
      const num = lastVar(item, 3) ?? 1;
      items.push({ gid, itemId, updateTime, num });
    }
  }
  return { totalPage, page, items };
}

type BagCountsPage = { totalPage: number; page: number; counts: Map<number, number> };

/** 同一份 0x1344 背包页里所有类型的道具数量；调用方按页码去重，重复响应不能累加。 */
function parseBagCountsPage(body: Uint8Array): BagCountsPage | null {
  const root = decodeProto(body);
  const totalPage = lastVar(root, 2);
  const page = lastVar(root, 3);
  const bag = lastBytes(root, 4);
  if (!totalPage || !page || !bag) return null;
  const counts = new Map<number, number>();
  for (const listBytes of allBytes(decodeProto(bag), 3)) {
    const list = decodeProto(listBytes);
    for (const itemBytes of allBytes(list, 2)) {
      const item = decodeProto(itemBytes);
      const itemId = lastVar(item, 2);
      if (itemId === undefined) continue;
      const num = lastVar(item, 3) ?? 1;
      if (!Number.isFinite(num) || num <= 0) continue;
      counts.set(itemId, (counts.get(itemId) ?? 0) + Math.floor(num));
    }
  }
  return { totalPage, page, counts };
}

/** 从背包页读取棱镜球相关数量：普通棱镜球、分光水晶和各赛季款棱镜球。 */
function buildPrismBag(messages: AppMessage[], warnings: string[]): LocalPrismBag | undefined {
  const pages = new Map<number, BagCountsPage>();
  let highestTotal = 0;
  for (const message of messages) {
    if (message.opcode !== OPCODE_BAG_PAGE_RSP) continue;
    const page = parseBagCountsPage(message.body);
    if (!page) continue;
    pages.set(page.page, page); // 同一页的重复响应只保留一份
    highestTotal = Math.max(highestTotal, page.totalPage);
  }
  if (!pages.size) return undefined;
  for (let page = 1; page <= highestTotal; page += 1) {
    if (!pages.has(page)) {
      warnings.push(`背包页不完整：抓到 ${pages.size}/${highestTotal} 页，未更新棱镜球数量。`);
      return undefined;
    }
  }
  const totals = new Map<number, number>();
  for (const page of pages.values()) {
    for (const [itemId, count] of page.counts) totals.set(itemId, (totals.get(itemId) ?? 0) + count);
  }
  const seasonal: Record<string, number> = {};
  for (const season of PRISM_BALL_SEASONS) seasonal[season.name] = totals.get(season.itemId) ?? 0;
  return {
    normal: totals.get(100286) ?? 0,
    crystal: totals.get(100699) ?? 0,
    seasonal,
  };
}

const HOME_ATTRIBUTE_LABELS = ['生命', '物攻', '魔攻', '物防', '魔防', '速度'];

/**
 * 个体 attribute_info 的 1..6 依次是生命/物攻/魔攻/物防/魔防/速度，
 * 每项里的字段 7 是天赋加点。缺失的字段按 proto3 默认值 0 处理。
 */
function attributePointsFromPet(pet: ProtoField[]): string[] | undefined {
  const bytes = lastBytes(pet, 14);
  if (!bytes) return undefined;
  const attributes = decodeProto(bytes);
  const points: string[] = [];
  let known = false;
  for (let index = 0; index < HOME_ATTRIBUTE_LABELS.length; index += 1) {
    const raw = lastBytes(attributes, index + 1);
    if (!raw) continue;
    known = true;
    const talent = countField(decodeProto(raw), 7) ?? 0;
    if (talent > 0) points.push(`${HOME_ATTRIBUTE_LABELS[index]}+${talent}`);
  }
  return known ? points : undefined;
}

type GlassPagePet = {
  gid: number;
  sid: string;
  level?: number;
  name?: string;
  mutation: number;
  glassType?: number;
  glassValue?: number;
  /** 家园快照用的个体资料，和炫彩信息来自同一份 0x1346 宠物记录。 */
  baseId?: number;
  gender?: number;
  nature?: number;
  heightCm?: number;
  weightKg?: number;
  voiceDb?: number;
  attributePoints?: string[];
};
type GlassPage = { totalPage: number; page: number; pets: GlassPagePet[] };

function parseGlassPage(body: Uint8Array): GlassPage | null {
  const root = decodeProto(body);
  const totalPage = lastVar(root, 2);
  const page = lastVar(root, 3);
  const petInfoBytes = lastBytes(root, 4);
  if (!totalPage || !page || page > totalPage || !petInfoBytes) return null;
  const petEntries = allBytes(decodeProto(petInfoBytes), 1);
  const pets: GlassPagePet[] = [];
  for (const petBytes of petEntries) {
    const pet = decodeProto(petBytes);
    const gid = lastVar(pet, 1);
    const confId = lastVar(pet, 2);
    const baseConfId = lastVar(pet, 15);
    const rawSid = baseConfId && baseConfId > 0 ? baseConfId : confId;
    if (gid === undefined || !rawSid || !Number.isSafeInteger(rawSid)) return null;
    const sid = String(rawSid < 3000 ? rawSid + 3000 : rawSid);
    const glassBytes = lastBytes(pet, 86);
    let glassType: number | undefined;
    let glassValue: number | undefined;
    if (glassBytes) {
      const glass = decodeProto(glassBytes);
      glassType = lastVar(glass, 1);
      glassValue = lastVar(glass, 2);
    }
    const nameBytes = lastBytes(pet, 3);
    const heightCm = lastVar(pet, 26);
    const weightGrams = lastVar(pet, 27);
    const voiceDb = signedField(pet, 93);
    const attributePoints = attributePointsFromPet(pet);
    pets.push({
      gid,
      sid,
      level: lastVar(pet, 10),
      mutation: countField(pet, 45) ?? 0,
      name: nameBytes ? textOf(nameBytes) : undefined,
      glassType,
      glassValue,
      baseId: rawSid,
      gender: lastVar(pet, 8),
      nature: lastVar(pet, 7),
      ...(heightCm !== undefined && heightCm > 0 ? { heightCm } : {}),
      ...(weightGrams !== undefined && weightGrams > 0 ? { weightKg: weightGrams / 1000 } : {}),
      ...(voiceDb !== undefined ? { voiceDb } : {}),
      ...(attributePoints !== undefined ? { attributePoints } : {}),
    });
  }
  return { totalPage, page, pets };
}

type PetCatalogRow = { id: string; name: string; form: string | null; handbookNo: string | null; icon: string | null };
const petById = new Map<string, PetCatalogRow>(
  (petCatalog as { pets: PetCatalogRow[] }).pets.map((pet) => [pet.id, pet]),
);

function displayPetName(sid: string, fallback?: string): string {
  const catalog = petById.get(sid);
  let name = catalog?.name ?? fallback ?? `精灵 #${sid}`;
  const form = catalog?.form;
  if (form && form !== '本来的样子' && !name.includes(form)) name = `${name}（${form}）`;
  return name;
}

function buildEggSnapshot(
  account: Account,
  messages: AppMessage[],
  warnings: string[],
): ShinyEggSnapshot | undefined {
  const pages = new Map<number, EggPage>();
  let highestTotal = 0;
  for (const message of messages) {
    if (message.opcode !== OPCODE_BAG_PAGE_RSP) continue;
    const page = parseEggPage(message.body);
    if (!page) continue;
    pages.set(page.page, page);
    highestTotal = Math.max(highestTotal, page.totalPage);
  }
  if (!pages.size) return undefined;
  for (let page = 1; page <= highestTotal; page += 1) {
    if (!pages.has(page)) {
      warnings.push(`异色蛋背包页不完整：抓到 ${pages.size}/${highestTotal} 页。`);
      return undefined;
    }
  }
  const byGid = new Map<number, EggPageItem>();
  for (const page of pages.values()) for (const item of page.items) byGid.set(item.gid, item);

  const eggByItemId = new Map<number, string>();
  for (const egg of shinyEggs) for (const itemId of egg.itemIds) eggByItemId.set(itemId, egg.id);
  const grouped = new Map<string, number[]>();
  for (const item of byGid.values()) {
    const eggId = eggByItemId.get(item.itemId);
    if (!eggId || !Number.isFinite(item.updateTime)) continue;
    const list = grouped.get(eggId) ?? [];
    const copies = Number.isFinite(item.num) && item.num > 0 ? Math.floor(item.num) : 1;
    for (let index = 0; index < copies; index += 1) list.push(item.updateTime);
    grouped.set(eggId, list);
  }
  const eggs = [...grouped.entries()]
    .map(([eggId, times]) => ({ eggId, times: [...times].sort((a, b) => a - b) }))
    .sort((a, b) => a.times[0] - b.times[0] || a.eggId.localeCompare(b.eggId));
  return {
    kind: SHINY_EGG_SNAPSHOT_KIND,
    version: SHINY_EGG_SNAPSHOT_VERSION,
    uid: account.uid,
    name: account.name,
    capturedAt: account.capturedAt,
    eggs,
  };
}

function buildGlassSnapshot(
  account: Account,
  messages: AppMessage[],
  warnings: string[],
): GlassSnapshot | undefined {
  const pages = new Map<number, GlassPage>();
  let highestTotal = 0;
  for (const message of messages) {
    if (message.opcode !== OPCODE_PET_PAGE_RSP) continue;
    const page = parseGlassPage(message.body);
    if (!page) continue;
    pages.set(page.page, page);
    highestTotal = Math.max(highestTotal, page.totalPage);
  }
  if (!pages.size) return undefined;
  for (let page = 1; page <= highestTotal; page += 1) {
    if (!pages.has(page)) {
      warnings.push(`宠物列表不完整：抓到 ${pages.size}/${highestTotal} 页。`);
      return undefined;
    }
  }

  const grouped = new Map<string, { speciesId: string; name: string; handbookNo?: string; icon?: string; cards: Map<string, GlassCardEntry> }>();
  for (const page of pages.values()) {
    for (const pet of page.pets) {
      const type = pet.glassType;
      const value = pet.glassValue;
      if ((type !== 1 && type !== 2) || value === undefined) continue;
      let card: GlassCardSelection;
      if (type === 1) {
        card = { kind: 'common', colorId: value % 2 ** 20, particleId: Math.floor(value / 2 ** 20) };
      } else {
        card = { kind: 'hidden', hiddenId: value };
      }
      const key = card.kind === 'hidden' ? `h${card.hiddenId}` : `c${card.colorId}:${card.particleId}`;
      let group = grouped.get(pet.sid);
      if (!group) {
        const catalog = petById.get(pet.sid);
        group = {
          speciesId: pet.sid,
          name: displayPetName(pet.sid, pet.name),
          handbookNo: catalog?.handbookNo ?? undefined,
          icon: catalog?.icon ?? undefined,
          cards: new Map(),
        };
        grouped.set(pet.sid, group);
      }
      const found = group.cards.get(key);
      if (found) found.count += 1;
      else group.cards.set(key, { card, count: 1 });
    }
  }
  if (!grouped.size) {
    warnings.push('宠物列表里没有解析到带 glass_info 的炫彩精灵。');
    return undefined;
  }
  const records: GlassRecord[] = [...grouped.values()].map((group) => {
    const cards = [...group.cards.values()].sort((a, b) => {
      if (a.count !== b.count) return b.count - a.count;
      if (a.card.kind !== b.card.kind) return a.card.kind === 'common' ? -1 : 1;
      if (a.card.kind === 'common' && b.card.kind === 'common') {
        return a.card.colorId - b.card.colorId || a.card.particleId - b.card.particleId;
      }
      if (a.card.kind === 'hidden' && b.card.kind === 'hidden') return a.card.hiddenId - b.card.hiddenId;
      return 0;
    });
    return {
      id: `g${group.speciesId}`,
      name: group.name,
      speciesId: group.speciesId,
      ...(group.handbookNo ? { handbookNo: group.handbookNo } : {}),
      ...(group.icon ? { icon: group.icon } : {}),
      cards,
    };
  });
  const quantity = (record: GlassRecord) => record.cards.reduce((sum, entry) => sum + entry.count, 0);
  records.sort((a, b) => quantity(b) - quantity(a) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return {
    kind: GLASS_SNAPSHOT_KIND,
    version: GLASS_SNAPSHOT_VERSION,
    uid: account.uid,
    name: account.name,
    capturedAt: account.capturedAt,
    records,
  };
}

/**
 * 从宠物列表（0x1346）的每一页整理出本地档案用的全部持有个体。
 * mutation 位标记：1 异色、8 炫彩；页面不完整时返回 undefined，避免用残缺名单覆盖。
 */
function buildLocalPets(messages: AppMessage[]): LocalProfilePet[] | undefined {
  const pages = new Map<number, GlassPage>();
  let highestTotal = 0;
  for (const message of messages) {
    if (message.opcode !== OPCODE_PET_PAGE_RSP) continue;
    const page = parseGlassPage(message.body);
    if (!page) continue;
    pages.set(page.page, page);
    highestTotal = Math.max(highestTotal, page.totalPage);
  }
  if (!pages.size) return undefined;
  for (let page = 1; page <= highestTotal; page += 1) if (!pages.has(page)) return undefined;

  const pets: LocalProfilePet[] = [];
  for (const page of pages.values()) {
    for (const pet of page.pets) {
      const catalog = petById.get(pet.sid);
      pets.push({
        id: pet.sid,
        name: displayPetName(pet.sid, pet.name),
        ...(pet.level !== undefined ? { level: pet.level } : {}),
        ...(catalog?.icon ? { image: catalog.icon } : {}),
        mutation: pet.mutation,
        ...(catalog?.handbookNo ? { handbookNo: catalog.handbookNo } : {}),
      });
    }
  }
  return pets;
}

const homeNatures = natureOptions as Record<string, { name: string; summary: string }>;
const homeVariants: Record<number, string> = { 0: '普通', 1: '异色', 8: '炫彩', 9: '异色炫彩' };
const homeGenders: Record<number, string> = { 0: '未知', 1: '雄性', 2: '雌性' };

/** 家园的 0x8106 记录只给出已放置精灵的 gid；个体详情仍来自同一份 0x1346 宠物列表。 */
function homePetDetail(pet: GlassPagePet): PetDetail {
  const nature = pet.nature === undefined ? undefined : homeNatures[String(pet.nature)];
  const voice = pet.voiceDb;
  const voiceKind = voice !== undefined && voice >= 96 && voice <= 100 ? '婉转声'
    : voice !== undefined && voice >= -100 && voice <= -96 ? '粗嗓门' : '';
  return {
    name: displayPetName(pet.sid, pet.name),
    ...(pet.level !== undefined ? { level: pet.level } : {}),
    ...(pet.heightCm !== undefined ? { heightCm: pet.heightCm } : {}),
    ...(pet.weightKg !== undefined ? { weightKg: pet.weightKg } : {}),
    ...(voice !== undefined ? { voiceDb: voice } : {}),
    ...(voiceKind ? { voiceKind } : {}),
    ...(pet.gender !== undefined ? { gender: homeGenders[pet.gender] ?? String(pet.gender) } : {}),
    ...(nature ? { natureName: nature.name, natureEffect: nature.summary } : {}),
    variant: homeVariants[pet.mutation] ?? '普通',
    isShiny: pet.mutation === 1 || pet.mutation === 9,
    ...(pet.baseId !== undefined ? { baseId: pet.baseId } : {}),
    petGid: pet.gid,
    ...(pet.attributePoints !== undefined ? { attributePoints: pet.attributePoints } : {}),
  };
}

/**
 * 从 0x8106 家园记录（已放置精灵的 gid 列表）和 0x1346 宠物列表（个体详情）
 * 整理一份家园快照。只认可当前登录账号自己的家园；资料不完整时不返回，
 * 让调用方保留本机上一次的家园记录。
 */
function buildHomeSnapshot(account: Account, messages: AppMessage[], warnings: string[]): LocalHomeSnapshot | undefined {
  const uid = Number(account.uid);
  let home: ProtoField[] | undefined;
  let homeName: string | undefined;
  for (const message of messages) {
    if (message.opcode !== OPCODE_HOME_INFO_RSP) continue;
    const root = decodeProto(message.body);
    if (lastVar(root, 4) !== uid) continue;
    const homeBytes = lastBytes(root, 2);
    if (!homeBytes) continue;
    const fields = decodeProto(homeBytes);
    if (!allBytes(fields, 40).length) continue;
    home = fields;
    const nameBytes = lastBytes(nested(root, 3), 1);
    homeName = nameBytes ? textOf(nameBytes) || undefined : undefined;
  }
  if (!home) return undefined;

  const gids: number[] = [];
  const seen = new Set<number>();
  for (const residentBytes of allBytes(home, 40)) {
    const core = nested(decodeProto(residentBytes), 1);
    const gid = lastVar(core, 1);
    if (gid === undefined || gid <= 0 || seen.has(gid)) continue;
    seen.add(gid);
    gids.push(gid);
  }

  const pages = new Map<number, GlassPage>();
  let highestTotal = 0;
  for (const message of messages) {
    if (message.opcode !== OPCODE_PET_PAGE_RSP) continue;
    const page = parseGlassPage(message.body);
    if (!page) continue;
    pages.set(page.page, page);
    highestTotal = Math.max(highestTotal, page.totalPage);
  }
  for (let page = 1; page <= highestTotal; page += 1) {
    if (!pages.has(page)) {
      warnings.push(`家园精灵资料不完整：宠物列表缺少第 ${page} 页，未更新家园信息。`);
      return undefined;
    }
  }

  const petByGid = new Map<number, GlassPagePet>();
  for (const page of pages.values()) for (const pet of page.pets) petByGid.set(pet.gid, pet);
  const pets: PetDetail[] = [];
  let missing = 0;
  for (const gid of gids) {
    const pet = petByGid.get(gid);
    if (!pet) {
      missing += 1;
      continue;
    }
    pets.push(homePetDetail(pet));
  }
  if (missing) {
    warnings.push(`家园有 ${missing} 只精灵缺少个体资料，未更新家园信息。`);
    return undefined;
  }
  return { capturedAt: account.capturedAt, ...(homeName ? { homeName } : {}), pets };
}

// 名片检测和正式导入共用登录校验，必须检查每条连接，不能读到首个 UID 就返回。
function* scanLogins(bytes: Uint8Array, warnings: string[], messages?: AppMessage[]): Generator<void, Login | undefined> {
  const { packets, truncated } = readPcapTcpPackets(bytes);
  if (truncated) warnings.push('pcap 文件尾部不完整。');
  if (!packets.length) {
    warnings.push('没有找到发往 8195 端口的游戏 TCP 数据；请在 PCAPdroid 里只抓洛克王国：世界并重新抓包。');
    return;
  }
  const flows = new Map<string, Flow>();
  for (const packet of packets) {
    const a = `${packet.srcIp}:${packet.srcPort}`;
    const b = `${packet.dstIp}:${packet.dstPort}`;
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    let flow = flows.get(key);
    if (!flow) {
      flow = { c2s: [], s2c: [] };
      flows.set(key, flow);
    }
    const segment = { sequence: packet.sequence, payload: packet.payload };
    if (packet.dstPort === GAME_PORT) flow.c2s.push(segment);
    else flow.s2c.push(segment);
  }

  let foundKey = false;
  let streamsComplete = true;
  let login: Login | undefined;
  for (const flow of flows.values()) {
    const result = messagesFromFlow(flow);
    foundKey = foundKey || result.foundKey;
    streamsComplete = streamsComplete && result.streamsComplete;
    // 每条连接单独确认归属。没有登录信息的连接和登录前的数据不能借用另一条连接的 UID。
    let identified = false;
    for (const message of result.messages) {
      if (message.opcode === OPCODE_LOGIN_RSP) {
        const parsed = parseLogin(message.body);
        if (!parsed) {
          warnings.unshift('存在无法确认 UID 的登录记录，请单独抓取当前账号的登录过程。');
          return;
        }
        if (login && login.account.uid !== parsed.account.uid) {
          warnings.unshift('文件包含多个账号的登录记录，无法安全合并。请只抓取当前账号。');
          return;
        }
        login = parsed;
        identified = true;
      } else if (identified) {
        messages?.push(message);
      }
      if (!messages) yield;
    }
  }
  if (foundKey === false) warnings.push('没有找到 GCP 会话密钥（0x1002 ACK）；请从进入游戏前开始抓包。');
  if (!streamsComplete) warnings.push('游戏 TCP 流有序列缺口，部分消息可能未解析。');
  if (!login) {
    warnings.push('pcap 里没有可用的登录响应（0x0102）；需要从游戏启动/登录前开始抓包。');
    return;
  }
  return login;
}

/** 名片只取归属，不生成或缓存精灵、背包等明细。逐批让出 JS 线程，离开页面即停。 */
export async function readPcapOwner(bytes: Uint8Array, active: () => boolean) {
  const warnings: string[] = [];
  const scan = scanLogins(bytes, warnings);
  let start = Date.now();
  while (active()) {
    const step = scan.next();
    if (step.done) {
      if (!step.value) throw new Error(warnings[0] ?? '无法确认抓包所属账号。');
      const { uid, capturedAt } = step.value.account;
      return { uid, capturedAt };
    }
    if (Date.now() - start >= 12) {
      await new Promise<void>(resolve => setTimeout(resolve, 0));
      start = Date.now();
    }
  }
  return undefined;
}

/**
 * 解析一份 PCAPdroid pcap。可同时得到本地个人档案、异色蛋与炫彩快照（pcap 里必须有对应的页面响应）。
 * 账号来自 0x0102 登录响应；找不到时返回空结果与 warning。
 */
export function parsePcapSnapshots(bytes: Uint8Array): PcapSnapshotResult {
  const warnings: string[] = [];
  const messages: AppMessage[] = [];
  const result = scanLogins(bytes, warnings, messages).next();
  if (!result.done || !result.value) return { warnings };
  const login = result.value;
  const account = login.account;
  const profile = profileFromLogin(login, warnings);
  const pets = buildLocalPets(messages);
  if (pets) {
    profile.pets = pets;
    profile.petsCapturedAt = account.capturedAt;
  }
  if (profile.handbookNos) profile.handbookCapturedAt = account.capturedAt;
  const prismBag = buildPrismBag(messages, warnings);
  if (prismBag) {
    profile.prismBag = prismBag;
    profile.prismBagCapturedAt = account.capturedAt;
  }
  const home = buildHomeSnapshot(account, messages, warnings);
  if (home) profile.home = home;

  const eggs = buildEggSnapshot(account, messages, warnings);
  const glass = buildGlassSnapshot(account, messages, warnings);
  if (!eggs && !glass && !warnings.length) warnings.push('pcap 里没有抓到异色蛋背包（0x1344）或宠物列表（0x1346）。');
  return { account, profile, eggs, glass, warnings };
}
