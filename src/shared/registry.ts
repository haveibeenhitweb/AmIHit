import accounts from '../../registry/accounts.json';
import banks from '../../registry/banks.json';
import countriesJson from '../../registry/countries.json';
import interestsJson from '../../registry/interests.json';
import markets from '../../registry/markets.json';
import packsJson from '../../registry/packs.json';
import sectorsJson from '../../registry/sectors.json';
import type { Country, Entity, Sector } from './types.ts';

export const groups = { banks: banks as Entity[], accounts: accounts as Entity[], markets: markets as Entity[] };
export const entities: Entity[] = [...groups.banks, ...groups.accounts, ...groups.markets];
export const countries = countriesJson as Country[];
export const sectors = sectorsJson as Sector[];
export const interests = interestsJson as { id: string; name: string; hint: string }[];
export const packs = packsJson as { id: string; name: string; hint: string; countries: string[]; sectors: string[]; interests: string[]; entities: string[] }[];

const byId = new Map(entities.map((e) => [e.id, e]));
const countryById = new Map(countries.map((c) => [c.id, c]));
const sectorById = new Map(sectors.map((s) => [s.id, s]));
export const entity = (id: string): Entity | undefined => byId.get(id);
export const entityName = (id: string): string => byId.get(id)?.name ?? id;
export const countryName = (id: string): string => countryById.get(id)?.name ?? id;
export const sectorName = (id: string): string => sectorById.get(id)?.name ?? id;
