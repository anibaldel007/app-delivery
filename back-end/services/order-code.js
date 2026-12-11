'use strict';

const BASE_CODE = 1001;
const CODE_PATTERN = /^DOS-(\d+)$/;

function suffixOf(entry) {
  const code = entry && typeof entry === 'object' ? entry.code : entry;
  if (typeof code !== 'string') return null;

  const match = CODE_PATTERN.exec(code.trim());
  if (!match) return null;

  const value = Number(match[1]);
  return Number.isSafeInteger(value) ? value : null;
}

function nextOrderCode(codes = []) {
  const suffixes = (Array.isArray(codes) ? codes : [])
    .map(suffixOf)
    .filter((value) => value !== null);

  const next = suffixes.length === 0 ? BASE_CODE : Math.max(...suffixes) + 1;
  return `DOS-${String(next).padStart(4, '0')}`;
}

module.exports = { BASE_CODE, nextOrderCode };
