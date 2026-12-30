/**
 * State Professional Tax, deducted monthly on gross salary.
 *
 * Slabs are taken from the state enactments as amended up to 2025. They change from time
 * to time — verify against the latest state notification before going live. States not
 * listed here do not levy PT on salaries (e.g. Delhi, Haryana, Uttar Pradesh, Rajasthan).
 */

type Slab = { upTo: number; amount: number };
interface StateRule {
  name: string;
  slabs: Slab[];
  /** Amount charged in February instead of the slab amount (to reach the ₹2,500 annual cap) */
  february?: number;
  /** Women are exempt up to this monthly gross */
  womenExemptUpTo?: number;
}

const RULES: Record<string, StateRule> = {
  KA: { name: 'Karnataka', slabs: [{ upTo: 24_999, amount: 0 }, { upTo: Infinity, amount: 200 }], february: 300 },
  MH: { name: 'Maharashtra', slabs: [{ upTo: 7_500, amount: 0 }, { upTo: 10_000, amount: 175 }, { upTo: Infinity, amount: 200 }], february: 300, womenExemptUpTo: 25_000 },
  TN: {
    name: 'Tamil Nadu',
    // Half-yearly slabs (₹180 … ₹1,250) expressed as monthly deductions.
    slabs: [{ upTo: 3_500, amount: 0 }, { upTo: 5_000, amount: 30 }, { upTo: 7_500, amount: 72 }, { upTo: 10_000, amount: 155 }, { upTo: 12_500, amount: 171 }, { upTo: Infinity, amount: 208 }],
  },
  TS: { name: 'Telangana', slabs: [{ upTo: 15_000, amount: 0 }, { upTo: 20_000, amount: 150 }, { upTo: Infinity, amount: 200 }] },
  AP: { name: 'Andhra Pradesh', slabs: [{ upTo: 15_000, amount: 0 }, { upTo: 20_000, amount: 150 }, { upTo: Infinity, amount: 200 }] },
  WB: { name: 'West Bengal', slabs: [{ upTo: 10_000, amount: 0 }, { upTo: 15_000, amount: 110 }, { upTo: 25_000, amount: 130 }, { upTo: 40_000, amount: 150 }, { upTo: Infinity, amount: 200 }] },
  GJ: { name: 'Gujarat', slabs: [{ upTo: 11_999, amount: 0 }, { upTo: Infinity, amount: 200 }] },
  MP: { name: 'Madhya Pradesh', slabs: [{ upTo: 18_750, amount: 0 }, { upTo: 25_000, amount: 125 }, { upTo: 33_333, amount: 167 }, { upTo: Infinity, amount: 208 }], february: 212 },
  OD: { name: 'Odisha', slabs: [{ upTo: 13_304, amount: 0 }, { upTo: 25_000, amount: 125 }, { upTo: Infinity, amount: 200 }], february: 300 },
  AS: { name: 'Assam', slabs: [{ upTo: 10_000, amount: 0 }, { upTo: 14_999, amount: 150 }, { upTo: 24_999, amount: 180 }, { upTo: Infinity, amount: 208 }] },
  KL: { name: 'Kerala', slabs: [{ upTo: 1_999, amount: 0 }, { upTo: 2_999, amount: 20 }, { upTo: 4_999, amount: 30 }, { upTo: 7_499, amount: 50 }, { upTo: 9_999, amount: 75 }, { upTo: 12_499, amount: 100 }, { upTo: 16_666, amount: 125 }, { upTo: 20_833, amount: 166 }, { upTo: Infinity, amount: 208 }] },
};

export function professionalTax(state: string, monthlyGross: number, month: number, gender?: string | null): number {
  const rule = RULES[state];
  if (!rule || monthlyGross <= 0) return 0;
  if (rule.womenExemptUpTo && gender?.toLowerCase().startsWith('f') && monthlyGross <= rule.womenExemptUpTo) return 0;
  const slab = rule.slabs.find((s) => monthlyGross <= s.upTo) ?? rule.slabs[rule.slabs.length - 1];
  if (slab.amount === 0) return 0;
  return month === 2 && rule.february ? rule.february : slab.amount;
}

export function ptStates() {
  return Object.entries(RULES).map(([code, r]) => ({ code, name: r.name }));
}
