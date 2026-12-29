// Rent vs buy, in today's money. Kept apart from the page so it can be tested.
// Every payment is discounted by what the cash could have earned in savings.
function rentVsBuy(v, maxYears) {
  const pct = x => x / 100, r = pct(v.rate) / 12, n = v.term * 12, save = 1 + pct(v.savings);
  const loan = v.price * (1 - pct(v.deposit));
  const monthly = r === 0 ? loan / n : loan * r / (1 - Math.pow(1 + r, -n));
  const upfront = v.price * (pct(v.deposit) + pct(v.fees));
  const out = [];
  let paid = upfront, rented = 0, owed = loan;
  for (let y = 1; y <= maxYears; y++) {
    const mid = Math.pow(save, y - 0.5);
    let year = 0;
    for (let m = 0; m < 12 && owed > 0.005; m++) {
      const interest = owed * r, pay = Math.min(monthly, owed + interest);
      owed = owed + interest - pay;
      year += pay;
    }
    paid += (year + v.service * v.sqm * Math.pow(1 + pct(v.rentgrowth), y - 1)) / mid;
    rented += v.rent * Math.pow(1 + pct(v.rentgrowth), y - 1) / mid;
    const sale = v.price * Math.pow(1 + pct(v.growth), y) * (1 - pct(v.sell)) - owed;
    out.push({ year: y, buy: paid - sale / Math.pow(save, y), rent: rented });
  }
  return { years: out, monthly, upfront, breakEven: (out.find((d, i) => out.slice(i).every(e => e.buy <= e.rent)) || {}).year || null };
}
if (typeof module !== "undefined") module.exports = { rentVsBuy };
