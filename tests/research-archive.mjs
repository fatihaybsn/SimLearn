import { readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';

export const archive = new URL('../CNN_Teknik_Arastirma_ve_SimStep.zip', import.meta.url);
const members = unzipSync(readFileSync(archive));

export function member(name) {
  if (!Object.hasOwn(members, name)) throw new Error('Araştırma arşivinde üye bulunamadı: ' + name);
  return Buffer.from(members[name]);
}

export function scenarioRecords() {
  return JSON.parse(member('scenarios.json')).scenarios;
}
