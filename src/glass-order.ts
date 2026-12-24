import catalog from './data/pet-catalog.json';
import type { GlassRecord } from './glass-store';

const byId = new Map<string, number>();
const byName = new Map<string, number>();
for (const pet of catalog.pets) {
  const number = Number(pet.handbookNo);
  if (!Number.isInteger(number) || number <= 0) continue;
  byId.set(pet.id, number);
  const form = pet.form;
  const name = form && form !== '本来的样子' && !pet.name.includes(form)
    ? `${pet.name}（${form}）` : pet.name;
  byName.set(name, number);
}

type Pet = Pick<GlassRecord, 'name' | 'speciesId' | 'handbookNo'>;

function handbookNumber(pet: Pet) {
  const number = Number(pet.handbookNo);
  if (Number.isInteger(number) && number > 0) return number;
  return byId.get(pet.speciesId ?? '') ?? byName.get(pet.name.trim()) ?? Infinity;
}

export function sortByHandbook<T extends Pet>(records: readonly T[]): T[] {
  return [...records].sort((a, b) => {
    const left = handbookNumber(a);
    const right = handbookNumber(b);
    return left === right ? 0 : left - right;
  });
}
