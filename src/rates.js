'use strict';
// Today's exchange rates, only when the user asks (the Refresh rates button) or has switched on
// the daily refresh. The request carries nothing about the user: it asks for the public US dollar
// rates of the euro and the rupee, which the European Central Bank publishes each working day
// and Frankfurter serves. The dirham is pegged at 3.6725 to the dollar, so it is worked out.
const { getter, testFeed, err } = require('./online');

const HOST = 'api.frankfurter.dev';
const PATH = '/v1/latest?base=USD&symbols=EUR,INR';
const AED_PER_USD = 3.6725;
const SOURCE = 'European Central Bank, via Frankfurter';
const TEST_FEED = testFeed('FT_RATES_FEED');
const net = getter({ partition: 'ft-rates', hosts: new Set([HOST]), test: TEST_FEED, who: 'the rates service' });

// Rupees for 1 unit of each currency, from Frankfurter's answer. Anything unexpected is refused.
function parseRates(text) {
  let j;
  try { j = JSON.parse(text); } catch { j = null; }
  const r = j && j.rates;
  const inr = r && Number(r.INR), eur = r && Number(r.EUR);
  if (!j || j.base !== 'USD' || !/^\d{4}-\d{2}-\d{2}$/.test(String(j.date)) || !(inr > 20 && inr < 1000) || !(eur > 0.2 && eur < 5)) {
    throw err('bad_rates', 'The rates service sent something unexpected, so your rates were kept as they are.');
  }
  const r4 = n => Math.round(n * 10000) / 10000;
  return { date: j.date, source: SOURCE, rates: { USD: r4(inr), EUR: r4(inr / eur), AED: r4(inr / AED_PER_USD) } };
}

async function fetchRates() {
  let buf;
  try { buf = await net.get((TEST_FEED || `https://${HOST}`) + PATH, 16 * 1024); }
  catch (e) { throw err(e.code, e.code === 'not_found' ? 'The rates service has moved, so your rates were kept as they are.' : `${e.message} Your rates were kept as they are.`); }
  return parseRates(buf.toString('utf8'));
}

module.exports = { fetchRates, parseRates, AED_PER_USD };
