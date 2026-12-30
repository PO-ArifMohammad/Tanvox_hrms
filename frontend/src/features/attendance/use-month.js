import { useState } from 'react';

const now = new Date();

export function useMonth() {
  const [ym, setYm] = useState({ year: now.getFullYear(), month: now.getMonth() + 1 });
  const shift = (n) => setYm(({ year, month }) => {
    const d = new Date(year, month - 1 + n, 1);
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  });
  const isCurrent = ym.year === now.getFullYear() && ym.month === now.getMonth() + 1;
  return { ...ym, shift, isCurrent };
}
