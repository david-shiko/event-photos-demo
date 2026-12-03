import type { Config } from '../config.ts';
import { hmacHex, safeEqual, type Db } from '../core.ts';
import { ApiError } from '../http.ts';
import { bumpAttempts, consumeCode, countCodes, countCodesByIp, deleteCodesForTarget, insertCode, lastCode } from '../db/codes.ts';
import { defaultName, upsertUserByTarget, type UserRow } from '../db/users.ts';

/**
 * Отправка кода уходит на вебхук: письмо и СМС ставит любой провайдер, который умеет
 * принять JSON. Своего SMTP и своего шлюза СМС не пишем — это чужая работа.
 */
export async function sendCode(
  cfg: Config,
  channel: 'email' | 'sms',
  target: string,
  code: string,
): Promise<void> {
  const url = channel === 'email' ? cfg.mailWebhookUrl : cfg.smsWebhookUrl;
  if (!url) {
    if (cfg.env === 'production') {
      throw new ApiError(503, 'channel_not_configured', 'Канал отправки кода не настроен');
    }
    console.info(`[код] ${channel} → ${target}: ${code}`);
    return;
  }
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (cfg.channelToken) headers.authorization = `Bearer ${cfg.channelToken}`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        channel,
        target,
        code,
        text: channel === 'email' ? `Код для входа: ${code}` : `${code} — код для входа`,
        ttlMinutes: Math.floor(cfg.codeTtlMs / 60_000),
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new ApiError(502, 'channel_failed', `Провайдер ${channel} не ответил`);
  }
  if (!response.ok) throw new ApiError(502, 'channel_failed', `Провайдер ${channel} отказал`);
}

export function normalizeEmail(raw: string): string | null {
  const value = raw.trim().toLowerCase();
  if (value.length < 5 || value.length > 200) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) ? value : null;
}

/** Россия — привычный вид; остальные номера держим в E.164 как пришли. */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length === 11 && digits.startsWith('8')) return `+7${digits.slice(1)}`;
  if (digits.length === 11 && digits.startsWith('7')) return `+${digits}`;
  if (digits.length === 10) return `+7${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return `+${digits}`;
  return null;
}

const CODE_ALPHABET = '0123456789';

function newCode(): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

const codeHash = (secret: string, channel: string, target: string, code: string): string =>
  hmacHex(secret, `${channel}:${target}:${code}`);

export type CodeContext = { db: Db; cfg: Config };

/** Выдать код: сначала лимиты, потом запись, потом отправка. Не отправилось — кода нет. */
export async function requestCode(
  ctx: CodeContext,
  input: { channel: 'email' | 'sms'; target: string; ip: string },
): Promise<{ expiresIn: number; devCode?: string }> {
  const target = input.channel === 'email' ? normalizeEmail(input.target) : normalizePhone(input.target);
  if (!target) throw new ApiError(400, 'bad_target', 'Проверьте адрес или номер');

  const at = Date.now();
  const last = lastCode(ctx.db, target);
  if (last && !last.consumed_at && at - last.created_at < ctx.cfg.codeCooldownMs) {
    throw new ApiError(429, 'code_too_soon', 'Код уже отправлен', {
      retryAfterSec: Math.ceil((last.created_at + ctx.cfg.codeCooldownMs - at) / 1000),
    });
  }
  if (countCodes(ctx.db, target, at - 3_600_000) >= ctx.cfg.codePerHour) {
    throw new ApiError(429, 'code_limit', 'Слишком много кодов', { retryAfterSec: 3600 });
  }
  if (countCodesByIp(ctx.db, input.ip, at - 3_600_000) >= ctx.cfg.codePerIpPerHour) {
    throw new ApiError(429, 'code_limit', 'Слишком много кодов', { retryAfterSec: 3600 });
  }

  const code = newCode();
  await sendCode(ctx.cfg, input.channel, target, code);
  deleteCodesForTarget(ctx.db, target);
  insertCode(ctx.db, {
    target,
    channel: input.channel,
    codeHash: codeHash(ctx.cfg.secret, input.channel, target, code),
    ttlMs: ctx.cfg.codeTtlMs,
    ip: input.ip,
  });
  return {
    expiresIn: Math.floor(ctx.cfg.codeTtlMs / 1000),
    ...(ctx.cfg.devExposeCodes ? { devCode: code } : {}),
  };
}

/** Проверить код и вернуть человека. Пять промахов — код сгорает вместе с попытками. */
export function verifyCode(
  ctx: CodeContext,
  input: { target: string; code: string },
): UserRow {
  const emailTarget = normalizeEmail(input.target);
  const phoneTarget = normalizePhone(input.target);
  const candidates = [emailTarget, phoneTarget].filter((value): value is string => Boolean(value));
  if (candidates.length === 0) throw new ApiError(400, 'bad_target');

  let row = null;
  for (const target of candidates) {
    const found = lastCode(ctx.db, target);
    if (found) {
      row = found;
      break;
    }
  }
  if (!row) throw new ApiError(401, 'code_invalid', 'Код не подходит');
  if (row.consumed_at) throw new ApiError(401, 'code_used', 'Код уже использован');
  if (row.expires_at <= Date.now()) throw new ApiError(401, 'code_expired', 'Код устарел');
  if (row.attempts >= 5) throw new ApiError(429, 'code_attempts', 'Попытки кончились');

  const expected = codeHash(ctx.cfg.secret, row.channel, row.target, input.code.trim());
  if (!safeEqual(expected, row.code_hash)) {
    bumpAttempts(ctx.db, row.id);
    throw new ApiError(401, 'code_invalid', 'Код не подходит');
  }

  consumeCode(ctx.db, row.id);
  const user = upsertUserByTarget(ctx.db, row.channel, row.target);
  return { ...user, name: user.name ?? defaultName(row.channel, row.target) };
}
